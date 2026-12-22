// The sample course as something the screens can talk to (lib/courses/sync.ts CoursesApi): a student's side and an
// instructor's side, in this tab's memory. Answers take a moment, like real ones, and it can pretend to be offline.
// Loaded only when somebody opens it.

import { COURSE_READS, COURSE_WRITES, type CourseCall } from "@/lib/courses/logic";
import { memoryService } from "@/lib/courses/memoryService";
import { SAMPLE_STUDENT, SAMPLE_TEACHER, buildSample } from "@/lib/courses/sample";
import type { CourseStore } from "@/lib/courses/store";
import type { CoursesApi } from "@/lib/courses/sync";
import type { MemoryCloud } from "@/lib/courses/memoryService";
import { todayIST } from "@/lib/dates";

export type SampleRole = "student" | "teacher";
export interface SampleSet {
  cloud: MemoryCloud;
  student: CoursesApi;
  teacher: CoursesApi;
}

/** An api over a store in memory. */
export function storeApi(store: CourseStore, service: CoursesApi["service"], delay = 0): CoursesApi {
  const listeners = new Set<() => void>();
  return {
    sample: true,
    service,
    async call(name: CourseCall, params: unknown) {
      if (delay) await new Promise((r) => setTimeout(r, delay));
      const now = Date.now();
      const write = name in COURSE_WRITES;
      const fn = (write ? COURSE_WRITES : COURSE_READS)[name as never] as (
        s: CourseStore,
        p: unknown,
        c: object,
      ) => never;
      const out = fn(store, params, { now, today: todayIST(now) });
      if (write) for (const l of [...listeners]) l();
      return out;
    },
    onChange(_name, fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

let made: Promise<SampleSet> | null = null;
/** The one sample set of this tab. */
export const sampleSet = (): Promise<SampleSet> =>
  (made ??= buildSample(Date.now(), todayIST()).then(({ cloud, student, teacher }) => {
    cloud.delay = 350;
    return {
      cloud,
      student: storeApi(student, memoryService(cloud, SAMPLE_STUDENT), 40),
      teacher: storeApi(teacher, memoryService(cloud, SAMPLE_TEACHER), 40),
    };
  }));
/** Forgets everything done in it. */
export const resetSample = () => void (made = null);
