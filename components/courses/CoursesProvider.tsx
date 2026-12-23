"use client";
// What every Courses page stands on (app/(app)/courses/layout.tsx): which data it talks to (the user's own courses, or
// the sample one), pictures in course texts, and the sync with an online course while one of its pages is open.
// Pages read with `useCourseQuery(name, params)` and write with `useCourseAction(name)`: names and shapes are in
// lib/courses/logic.ts, and nothing here or above it cares where the answers come from.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";
import { Loading, useToast } from "@/components/ui";
import { ImageProvider } from "@/components/utils";
import type { CourseCall, CourseParams, CourseResult } from "@/lib/courses/logic";
import type { SampleRole, SampleSet } from "@/lib/courses/sampleApi";
import type { CourseUser } from "@/lib/courses/service";
import { RecoveryDialog } from "@/components/courses/RecoveryCode";
import { liveApi } from "@/lib/courses/live";
import { openFile, startSync, type CoursesApi, type SyncState } from "@/lib/courses/sync";
import { carries } from "@/lib/courses/file";
import { hashImage, imageProblem, imageRef } from "@/lib/images";

const SAMPLE_KEY = "orbit.courses.sample"; // this tab only: which side of the sample course is open
const NO_SYNC: SyncState = { phase: "off", problem: null, waiting: 0 };

interface Courses {
  api: CoursesApi;
  /** the side of the sample course that is showing, or null for the user's own courses */
  sample: SampleRole | null;
  sampleSet: SampleSet | null;
  setSample: (role: SampleRole | null) => void;
  /** starts the sample course over */
  restartSample: () => void;
  canLeaveSample: boolean;
  sync: SyncState;
  retrySync: () => void;
}
const Ctx = createContext<Courses | null>(null);

export function useCourses(): Courses {
  const c = useContext(Ctx);
  if (!c) throw new Error("Courses pages need <CoursesProvider>.");
  return c;
}

const listeners = new Set<() => void>();
let memory: SampleRole | null | undefined; // for browsers that refuse sessionStorage
const readSample = (): SampleRole | null => {
  if (memory !== undefined) return memory;
  let v: string | null = null;
  try {
    v = sessionStorage.getItem(SAMPLE_KEY);
  } catch {
    // refused: fine
  }
  return (memory = v === "student" || v === "teacher" ? v : liveApi ? null : "student");
};
const writeSample = (role: SampleRole | null) => {
  memory = role;
  try {
    if (role) sessionStorage.setItem(SAMPLE_KEY, role);
    else sessionStorage.removeItem(SAMPLE_KEY);
  } catch {
    // refused: it still holds until the page is reloaded
  }
  for (const fn of listeners) fn();
};

export function CoursesProvider({ children }: { children: ReactNode }) {
  const sample = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    readSample,
    () => null,
  );
  const [set, setSet] = useState<SampleSet | null>(null);
  const [round, setRound] = useState(0);
  const wanted = sample !== null;
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void import("@/lib/courses/sampleApi").then((m) => m.sampleSet()).then((s) => live && setSet(s));
    return () => {
      live = false;
    };
  }, [wanted, round]);
  const restartSample = useCallback(() => {
    void import("@/lib/courses/sampleApi").then((m) => {
      m.resetSample();
      setSet(null);
      setRound((n) => n + 1);
    });
  }, []);

  const api = sample ? (set?.[sample] ?? null) : liveApi ? liveApi() : null;
  if (!api) return <Loading label="Setting up the sample course…" className="min-h-[60vh]" />;
  return (
    <Inner
      key={`${sample ?? "live"}-${round}`}
      base={{ api, sample, sampleSet: set, setSample: writeSample, restartSample, canLeaveSample: !!liveApi }}
    >
      {children}
    </Inner>
  );
}

function Inner({ base, children }: { base: Omit<Courses, "sync" | "retrySync">; children: ReactNode }) {
  const { api } = base;
  const course = useSearchParams().get("course");
  const [sync, setSync] = useState<SyncState>(NO_SYNC);
  const running = useRef<{ retry(): void } | null>(null);

  // the course went online, or offline: start over
  const online = useCourseQueryOn(api, "course", { course: course ?? "" }).data?.online_at ?? null;
  useEffect(() => {
    setSync(NO_SYNC);
    if (!course || !online) return;
    const s = startSync(api, course, setSync);
    running.current = s;
    return () => {
      running.current = null;
      s.stop();
    };
  }, [api, course, online]);
  const retrySync = useCallback(() => running.current?.retry(), []);

  const value = useMemo<Courses>(() => ({ ...base, sync, retrySync }), [base, sync, retrySync]);
  return (
    <Ctx.Provider value={value}>
      <CoursePictures api={api} course={course}>
        {children}
      </CoursePictures>
      <RecoveryDialog />
    </Ctx.Provider>
  );
}

/** Pictures in course texts: from this browser, or fetched once from the online course. */
function CoursePictures({ api, course, children }: { api: CoursesApi; course: string | null; children: ReactNode }) {
  const urls = useRef(new Map<string, string>());
  const asked = useRef(new Set<string>());
  const [version, bump] = useState(0);
  useEffect(() => {
    const map = urls.current;
    return () => map.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  const resolve = useCallback(
    (hash: string) => {
      const known = urls.current.get(hash);
      if (known || asked.current.has(hash)) return known;
      asked.current.add(hash);
      const get = course ? openFile(api, course, hash) : api.call("file", { hash });
      get
        .then((f) => {
          if (!f) return;
          urls.current.set(hash, URL.createObjectURL(new Blob([f.bytes as Uint8Array<ArrayBuffer>], { type: f.mime })));
          bump((n) => n + 1);
        })
        .catch(() => undefined); // not here and not online: the text shows its description instead
      return undefined;
    },
    // a new function after each picture that arrives, so texts are drawn again
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, course, version],
  );
  const add = useCallback(
    async (file: File) => {
      const problem = imageProblem(file) ?? (carries(file.type) ? null : "Use a PNG, JPG, GIF or WebP picture here.");
      if (problem) throw new Error(problem);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const hash = await hashImage(bytes);
      await api.call("putFile", { hash, mime: file.type, bytes });
      asked.current.delete(hash);
      return imageRef(hash);
    },
    [api],
  );
  return (
    <ImageProvider resolve={resolve} add={add}>
      {children}
    </ImageProvider>
  );
}

// ---------------------------------------------------------------------------------------------------------------- hooks

export interface CourseQuery<T> {
  data: T | undefined; // the last answer, kept while asking again
  error: string | null;
  loading: boolean; // nothing to show yet
}

function useCourseQueryOn<N extends CourseCall>(
  api: CoursesApi,
  name: N,
  params: CourseParams<N>,
): CourseQuery<CourseResult<N>> {
  const key = JSON.stringify(params ?? null);
  const [state, setState] = useState<{ key: string; data?: CourseResult<N>; error: string | null }>({
    key,
    error: null,
  });
  const [version, setVersion] = useState(0);
  useEffect(() => api.onChange(name, () => setVersion((n) => n + 1)), [api, name]);
  useEffect(() => {
    let live = true;
    api
      .call(name, (key === "null" ? undefined : JSON.parse(key)) as CourseParams<N>)
      .then((data) => live && setState({ key, data, error: null }))
      .catch((e: Error) => live && setState((s) => ({ ...s, key, error: e.message })));
    return () => {
      live = false;
    };
  }, [api, name, key, version]);
  const fresh = state.data !== undefined || state.error !== null;
  return { data: state.data, error: state.error, loading: !fresh };
}

/** A named read (lib/courses/logic.ts COURSE_READS), kept up to date while it is shown. */
export function useCourseQuery<N extends CourseCall>(name: N, params: CourseParams<N>): CourseQuery<CourseResult<N>> {
  return useCourseQueryOn(useCourses().api, name, params);
}

/** A named write. Resolves to its result, or undefined when it failed (a toast says why). */
export function useCourseAction<N extends CourseCall>(name: N) {
  const { api } = useCourses();
  const toast = useToast();
  const [pending, setPending] = useState(0);
  const run = useCallback(
    async (params: CourseParams<N>): Promise<CourseResult<N> | undefined> => {
      setPending((n) => n + 1);
      try {
        return await api.call(name, params);
      } catch (e) {
        toast(e instanceof Error ? e.message : "That couldn't be saved.", "error");
        return undefined;
      } finally {
        setPending((n) => n - 1);
      }
    },
    [api, name, toast],
  );
  return { run, pending: pending > 0 };
}

/** Who is signed in online. */
export function useCourseUser(): CourseUser | null {
  const { api } = useCourses();
  const [user, setUser] = useState<CourseUser | null>(() => api.service.user());
  useEffect(() => api.service.onUser(setUser), [api]);
  return user;
}
