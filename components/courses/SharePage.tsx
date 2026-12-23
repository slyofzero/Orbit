"use client";
// /courses/teach/c/share: what goes out and what stays, then the two ways to share (online, or a file), then the
// invite. The page never says students have something they may not have.

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Callout,
  Card,
  CopyButton,
  Dialog,
  Disclosure,
  EmptyState,
  Pill,
  ProgressBar,
  Text,
  useToast,
} from "@/components/ui";
import { IconCloud, IconDownload, IconTrash } from "@/components/icons";
import { NavShare } from "@/components/navIcons";
import { CoursePage, useParam } from "@/components/courses/bits";
import { useCourseAction, useCourseQuery, useCourseUser, useCourses } from "@/components/courses/CoursesProvider";
import { NotConnected, SignInDialog } from "@/components/courses/SignIn";
import { packCourseFile, slug } from "@/lib/courses/file";
import { postVersion, type CourseResult } from "@/lib/courses/logic";
import { inviteLink, sizeText } from "@/lib/courses/rules";
import { asOnline, publishOnline } from "@/lib/courses/sync";
import { ago, plural } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import { downloadBlob } from "@/lib/download";

type Sharing = CourseResult<"sharing">;
const FREE_SPACE = 1024 ** 3; // Firestore's free plan, for everything in this Orbit together

export function SharePage() {
  const id = useParam("course");
  const { data, error } = useCourseQuery("sharing", { course: id });
  return (
    <CoursePage
      course={data?.course}
      error={error}
      title="Share"
      sub={
        data &&
        (data.course.shared_at
          ? `Last shared ${ago(data.course.shared_at)}${data.changed ? ". Something has changed since" : ""}.`
          : "Not shared with anybody yet.")
      }
    >
      {data &&
        (data.shared === 0 ? (
          <EmptyState
            icon={<NavShare />}
            title="Nothing is ready to go out"
            action={
              <Button variant="primary" href={to.content(id)}>
                Go to Content
              </Button>
            }
          >
            {data.drafts
              ? `You have ${plural(data.drafts, "draft", "drafts")}. Share at least one of them on the Content page, then come back.`
              : "Add something on the Content page and share it, then come back."}
          </EmptyState>
        ) : (
          <div className="grid max-w-[900px] gap-5">
            <GoesOut d={data} />
            <Online d={data} />
            <AsFile d={data} />
            <Invite d={data} />
            <Members d={data} />
          </div>
        ))}
    </CoursePage>
  );
}

const Step = ({ n }: { n: number }) => (
  <span className="grid size-7 flex-none place-items-center rounded-full bg-accent font-display text-[0.95rem] font-bold text-on-accent">
    {n}
  </span>
);
const titled = (n: number, text: string) => (
  <span className="flex items-center gap-2.5">
    <Step n={n} />
    {text}
  </span>
);

function GoesOut({ d }: { d: Sharing }) {
  return (
    <Card title={titled(1, "What goes out")}>
      <div className="grid gap-3">
        <span className="flex flex-wrap gap-1.5">
          <Pill tone="green">{plural(d.shared, "shared thing", "shared things")}</Pill>
          {d.pdfs > 0 && <Pill>{`${plural(d.pdfs, "PDF", "PDFs")}, ${sizeText(d.pdfBytes)}`}</Pill>}
          {d.posts > 0 && <Pill>{plural(d.posts, "post", "posts")}</Pill>}
          {d.drafts > 0 && <Pill tone="hi">{`${plural(d.drafts, "draft stays", "drafts stay")} with you`}</Pill>}
        </span>
        <Text variant="muted">Students' answers and marks are never part of it.</Text>
        {d.withKeys.length > 0 && (
          <Callout tone="warn" title="The answers to these travel along">
            {`${d.withKeys.map((n) => `**${n}**`).join(", ")}: students see the results right after they finish, so the right answers have to be in their copy. Somebody who digs through it can read them early.`}
          </Callout>
        )}
        {d.withoutKeys > 0 && (
          <Text variant="hint">
            {`${plural(d.withoutKeys, "assignment keeps its", "assignments keep their")} answers with you until you return the marked work.`}
          </Text>
        )}
      </div>
    </Card>
  );
}

function Online({ d }: { d: Sharing }) {
  const { api, sync } = useCourses();
  const user = useCourseUser();
  const toast = useToast();
  const course = d.course;
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState<{ what: string; part: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [space, setSpace] = useState<number | null>(null);
  const [down, setDown] = useState(false);
  const online = !!course.online_at;
  const uid = user?.id;

  const measure = useCallback(async () => {
    try {
      setSpace((await api.service.files.list(course.id)).reduce((n, f) => n + f.size, 0));
    } catch {
      setSpace(null); // only information: the page works without it
    }
  }, [api, course.id]);
  useEffect(() => {
    if (online && uid === course.owner_id) void measure();
  }, [online, uid, course.owner_id, measure]);

  const go = async () => {
    setProblem(null);
    setBusy({ what: "Getting it ready", part: 0 });
    try {
      await publishOnline(api, course.id, (what, part) => setBusy({ what, part }));
      toast(online ? "The new version is online." : "Your course is online.");
      void measure();
    } catch (e) {
      setProblem(asOnline(e).message);
    } finally {
      setBusy(null);
    }
  };
  if (api.service.kind === "off")
    return (
      <Card title={titled(2, "Share it online")}>
        <NotConnected />
      </Card>
    );
  return (
    <Card
      title={titled(2, "Share it online")}
      subtitle="Students join with the code. Work, marks and posts travel by themselves."
      actions={online && <Pill tone="green">Online</Pill>}
    >
      <div className="grid gap-4">
        {busy ? (
          <ProgressBar label={busy.what} value={Math.round(busy.part * 100)} />
        ) : !user ? (
          <div className="flex flex-wrap items-center gap-3">
            <Text className="min-w-[200px] flex-1">
              An online course belongs to an account, so nobody else can change it.
            </Text>
            <Button variant="primary" onClick={() => setSignIn(true)}>
              Sign in
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant={!online || d.changed ? "primary" : "soft"}
              icon={<IconCloud />}
              disabled={sync.phase === "wrong-account"}
              onClick={() => void go()}
            >
              {!online ? "Put the course online" : d.changed ? "Share the changes" : "Share again"}
            </Button>
            <Text as="span" variant="hint">{`Signed in as ${user.name}`}</Text>
            {online && (
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setDown(true)}>
                Take it offline…
              </Button>
            )}
          </div>
        )}
        {problem && (
          <div role="alert">
            <Callout tone="warn" title="It isn't shared yet">
              {`${problem} What was uploaded so far is kept, so trying again is quicker.`}
            </Callout>
          </div>
        )}
        {space !== null && (
          <Text variant="hint">
            {`The files of this course take ${space ? sizeText(space) : "no space"} (${((space / FREE_SPACE) * 100).toFixed(1)}%) of the free 1 GB that all online courses of this Orbit share.`}
          </Text>
        )}
      </div>
      <SignInDialog open={signIn} onClose={() => setSignIn(false)} why="To put a course online" />
      <Dialog
        open={down}
        onClose={() => setDown(false)}
        title="Take the course offline?"
        footer={
          <>
            <Button variant="soft" onClick={() => setDown(false)}>
              Keep it online
            </Button>
            <TakeDown course={course.id} onDone={() => setDown(false)} />
          </>
        }
      >
        <Text>
          Its online copy goes, with the work, marks and posts in it. This browser keeps its own copy, and so do your
          students, but nothing travels between you any more. Whatever a student sent that this browser hasn't fetched
          yet is lost.
        </Text>
      </Dialog>
    </Card>
  );
}

function TakeDown({ course, onDone }: { course: string; onDone: () => void }) {
  const { api } = useCourses();
  const off = useCourseAction("wentOffline");
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="danger"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api.service.unpublish(course);
          await off.run({ course });
          toast("The course is offline.");
          onDone();
        } catch (e) {
          toast(asOnline(e).message, "error");
        } finally {
          setBusy(false);
        }
      }}
    >
      Take it offline
    </Button>
  );
}

function AsFile({ d }: { d: Sharing }) {
  const { api } = useCourses();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const course = d.course;
  const save = async () => {
    setBusy(true);
    try {
      const f = await api.call("buildCourse", { course: course.id });
      const name = `${slug(course.name)}-course-v${f.file.revision}.zip`;
      downloadBlob(name, new Blob([packCourseFile(f)], { type: "application/zip" }));
      await api.call("shared", {
        course: course.id,
        revision: f.file.revision,
        // an online course's students still wait for "Share the changes": a saved copy doesn't reach them
        at: course.online_at ? (course.shared_at ?? f.file.saved_at) : f.file.saved_at,
        posts: course.online_at ? [] : f.file.posts.map(postVersion),
      });
      toast(`Saved ${name}. Your students have it once you've sent it to them.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "The file couldn't be saved.", "error");
    } finally {
      setBusy(false);
    }
  };
  const button = (
    <Button
      variant={course.online_at ? "soft" : "primary"}
      icon={<IconDownload />}
      loading={busy}
      onClick={() => void save()}
    >
      Save the course file
    </Button>
  );
  if (course.online_at)
    return (
      <Disclosure title="Save the course as a file too">
        <div className="grid justify-items-start gap-3">
          <Text>For a student without an account, or as a copy to keep.</Text>
          {button}
        </div>
      </Disclosure>
    );
  return (
    <Card title={titled(3, "Or share it as a file")} subtitle="No accounts and nothing to set up.">
      <div className="grid justify-items-start gap-3">
        <Text block>
          {
            "1. Save the file and send it to your students, the way you usually send them things.\n2. They open it in their Orbit, under **Courses**, then **Add a course**.\n3. Changed something? Save a new file and send it again. Their answers and notes stay."
          }
        </Text>
        {button}
      </div>
    </Card>
  );
}

function Invite({ d }: { d: Sharing }) {
  const { api } = useCourses();
  const course = d.course;
  const link = inviteLink(typeof location === "undefined" ? "" : location.origin, course.code);
  // without an online copy, the code only leads somewhere when the course file is published with the site
  if (!course.online_at && api.service.kind !== "off") return null;
  return (
    <Card
      title={course.online_at ? titled(3, "Invite your students") : "The course code"}
      subtitle={
        course.online_at
          ? "They see the course's name and who teaches it, then decide."
          : "Every course has one. It opens the course only when its file is published with this site."
      }
    >
      <div className="grid gap-4">
        <span className="font-mono text-[2rem] leading-none font-bold tracking-[0.18em]">{course.code}</span>
        <span className="flex flex-wrap gap-2">
          <CopyButton text={link} label="Copy the invite link" />
          <CopyButton text={course.code} label="Copy the code" />
        </span>
        {!course.online_at && (
          <Text variant="hint">
            Publishing a file means putting it in the site's own `public/courses` folder, where anybody can download it.
            The steps are in `docs/COURSES.md`.
          </Text>
        )}
      </div>
    </Card>
  );
}

function Members({ d }: { d: Sharing }) {
  const { api } = useCourses();
  const remove = useCourseAction("removeMember");
  const toast = useToast();
  const [going, setGoing] = useState<Sharing["members"][number] | null>(null);
  if (!d.members.length) return null;
  const online = !!d.course.online_at;
  return (
    <Card
      title={`Students (${d.members.length})`}
      subtitle={online ? undefined : "Everybody whose hand-in file you have opened."}
    >
      <ul className="m-0 list-none p-0">
        {d.members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 border-t border-line-2 py-2.5 first:border-t-0">
            <Text className="flex-1 font-semibold">{m.name}</Text>
            <Text variant="hint">{`since ${ago(m.joined_at)}`}</Text>
            <Button size="sm" variant="ghost" icon={<IconTrash />} onClick={() => setGoing(m)}>
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <Dialog
        open={going !== null}
        onClose={() => setGoing(null)}
        title={`Remove ${going?.name ?? ""}?`}
        footer={
          <>
            <Button variant="soft" onClick={() => setGoing(null)}>
              Keep them
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                const m = going!;
                setGoing(null);
                try {
                  if (online) await api.service.removeMember(d.course.id, m.member_id);
                  await remove.run({ member: m.id });
                } catch (e) {
                  toast(asOnline(e).message, "error");
                }
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <Text>
          {online
            ? "They can't open the online course any more, unless they join again with the code. The work they handed in stays here."
            : "Only from this list. The work they handed in stays."}
        </Text>
      </Dialog>
    </Card>
  );
}
