"use client";
// /courses/c/assignment?course=…&item=…: what to do, what to read with it, the questions, and handing it in. Answers
// are saved in this browser as they are given; reaching the instructor is a separate step, and the page says which of
// the two happened.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Callout, Card, Dialog, Pill, ProgressBar, Rich, Text } from "@/components/ui";
import { IconChevronLeft, IconExternal } from "@/components/icons";
import { CoursePage, KindIcon, useName, useParam } from "@/components/courses/bits";
import { useCourseAction, useCourseQuery, useCourses } from "@/components/courses/CoursesProvider";
import { CoursePdf } from "@/components/courses/CoursePdf";
import { CourseQuestion } from "@/components/courses/CourseQuestion";
import { HandinButton } from "@/components/courses/Handin";
import { ItemPosts } from "@/components/courses/Posts";
import { answered, dueText, fmtScore, hostOf, isLate, sizeText, standing } from "@/lib/courses/rules";
import { ago, plural } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import { todayIST } from "@/lib/dates";
import type { ItemPage } from "@/lib/courses/logic";
import type { CourseAnswer } from "@/types/platform/courses";

export function AssignmentPage() {
  const course = useParam("course");
  const id = useParam("item");
  const list = useCourseQuery("course", { course });
  const { data, error } = useCourseQuery("item", { item: id });
  const i = data?.item;
  const s =
    data &&
    data.course.role === "take" &&
    standing({
      item: data.item,
      questions: data.questions.length,
      submission: data.submission,
      returned: !!data.mark,
      ticked: !!data.state?.done_at,
      online: !!data.course.online_at,
      today: todayIST(),
    });
  return (
    <CoursePage
      course={list.data}
      loading={list.loading || (data === undefined && !error)}
      error={error ?? (data === null ? "Your instructor took this out of the course, or hasn't shared it." : null)}
      back={{ href: to.assignments(course), label: "Assignments" }}
      title={i?.name ?? ""}
      sub={
        i && (
          <span className="flex flex-wrap items-center gap-2">
            {s && <Pill tone={s.tone}>{s.text}</Pill>}
            <span>{dueText(i.on_date, todayIST())}</span>
            {data.questions.length > 0 && (
              <span>{`${plural(data.questions.length, "question", "questions")}, ${plural(+data.questions.reduce((n, q) => n + q.marks, 0).toFixed(2), "mark", "marks")}`}</span>
            )}
          </span>
        )
      }
    >
      {data && <Body key={data.item.id} page={data} />}
    </CoursePage>
  );
}

const TYPING_WAIT = 500; // ms after the last key

function Body({ page }: { page: ItemPage }) {
  const { api } = useCourses();
  const { course, item, questions, submission, mark, score, posts } = page;
  const at = useParam("at");
  const preview = course.role === "teach";
  const finished = !!submission?.submitted_at;
  const [answers, setAnswers] = useState<Record<string, CourseAnswer>>(submission?.answers ?? {});
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(0);
  const waiting = useRef(new Map<string, { t: ReturnType<typeof setTimeout>; a: CourseAnswer }>());
  const [asking, setAsking] = useState(false);
  const submit = useCourseAction("submit");
  const reopen = useCourseAction("reopen");
  const tick = useCourseAction("tick");
  const { ask, dialog } = useName();
  const [jump, setJump] = useState(at ? { id: at, key: 1 } : null);
  const [pdf, setPdf] = useState<number | null>(() => {
    const file = posts.find((p) => p.id === at)?.anchor?.file;
    const k = file ? item.attachments.findIndex((a) => a.hash === file) : -1;
    return k >= 0 ? k : null;
  });

  const store = useCallback(
    async (question: string, a: CourseAnswer) => {
      setSaving((n) => n + 1);
      try {
        await api.call("answer", { item: item.id, question, answer: a });
        setSaveProblem(null);
      } catch (e) {
        setSaveProblem(e instanceof Error ? e.message : "Your last answer couldn't be saved.");
        throw e;
      } finally {
        setSaving((n) => n - 1);
      }
    },
    [api, item.id],
  );
  /** Saves whatever is still waiting for the typing to stop. */
  const flush = useCallback(async () => {
    const all = [...waiting.current];
    waiting.current.clear();
    for (const [q, w] of all) {
      clearTimeout(w.t);
      await store(q, w.a);
    }
  }, [store]);
  useEffect(() => {
    const hide = () => void flush().catch(() => undefined);
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      hide();
    };
  }, [flush]);

  const set = (q: string, a: CourseAnswer) => {
    setAnswers((x) => ({ ...x, [q]: a }));
    const w = waiting.current.get(q);
    if (w) clearTimeout(w.t);
    waiting.current.delete(q);
    if (a.typed === null) return void store(q, a).catch(() => undefined);
    waiting.current.set(q, {
      a,
      t: setTimeout(() => {
        waiting.current.delete(q);
        void store(q, a).catch(() => undefined);
      }, TYPING_WAIT),
    });
  };
  // starter code alone is not an answer
  const isAnswered = useCallback(
    (q: (typeof questions)[number]) =>
      answered(answers[q.id]) && !(q.type === "code" && (answers[q.id].typed ?? "") === (q.body.starter ?? "")),
    [answers],
  );
  const open = useMemo(
    () => questions.map((q, i) => [q, i + 1] as const).filter(([q]) => !isAnswered(q)),
    [questions, isAnswered],
  );
  const finish = async () => {
    try {
      await flush();
    } catch {
      return; // the problem is on screen, and nothing was finished
    }
    setAsking(false);
    ask(
      (name) =>
        void submit.run({ item: item.id, name }).then((ok) => ok && window.scrollTo({ top: 0, behavior: "smooth" })),
    );
  };

  if (pdf !== null && item.attachments[pdf]) {
    const a = item.attachments[pdf];
    return (
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="soft" icon={<IconChevronLeft />} onClick={() => setPdf(null)}>
            Back to the assignment
          </Button>
          <Text className="font-bold">{a.name}</Text>
        </div>
        <CoursePdf page={page} file={{ hash: a.hash, url: a.url, name: a.name }} readOnly={preview} goTo={jump} />
      </div>
    );
  }

  const shown = finished ? submission.answers : answers;
  return (
    <div className="grid max-w-[900px] gap-5">
      {finished && <Outcome page={page} onReopen={() => void reopen.run({ item: item.id })} />}
      {mark?.feedback && (
        <Card title="From your instructor">
          <Rich text={mark.feedback} block />
        </Card>
      )}
      {item.note && (
        <Card title="What to do">
          <Rich text={item.note} block />
        </Card>
      )}
      {item.attachments.length > 0 && (
        <Card title="Read first">
          <ul className="m-0 grid list-none gap-3 p-0">
            {item.attachments.map((a, k) => (
              <li key={k} className="flex flex-wrap items-center gap-3">
                <KindIcon kind={a.kind === "pdf" ? "pdf" : "link"} />
                <div className="min-w-[160px] flex-1">
                  <Text className="font-bold">{a.name}</Text>
                  <Text variant="hint">
                    {a.kind === "pdf" ? (a.size ? sizeText(a.size) : "PDF") : hostOf(a.url ?? "")}
                  </Text>
                </div>
                {a.kind === "pdf" ? (
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() =>
                      void flush().then(
                        () => setPdf(k),
                        () => undefined,
                      )
                    }
                  >
                    Read it
                  </Button>
                ) : (
                  a.url && (
                    <Button size="sm" variant="soft" iconAfter={<IconExternal />} href={a.url}>
                      Open
                    </Button>
                  )
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {questions.map((q, k) => (
        <CourseQuestion
          key={q.id}
          q={q}
          n={k + 1}
          answer={shown[q.id]}
          onAnswer={finished || preview ? undefined : (a) => set(q.id, a)}
          score={score?.by[q.id]}
        />
      ))}

      {!finished && !preview && questions.length > 0 && (
        <Card className="sticky bottom-3 z-10 max-[760px]:bottom-[84px]">
          <div className="flex flex-wrap items-center gap-4">
            <div className="min-w-[180px] flex-1">
              <ProgressBar
                value={questions.length - open.length}
                max={questions.length}
                label={`${questions.length - open.length} of ${questions.length} answered`}
              />
            </div>
            <Text variant="hint" className="tabular-nums">
              {saveProblem ? "Not saved" : saving ? "Saving…" : "Saved in this browser"}
            </Text>
            <Button
              variant="primary"
              loading={submit.pending}
              onClick={() => (open.length ? setAsking(true) : void finish())}
            >
              {course.online_at ? "Hand in" : "Finish"}
            </Button>
          </div>
          {saveProblem && (
            <div role="alert" className="mt-3">
              <Callout tone="warn">{saveProblem}</Callout>
            </div>
          )}
        </Card>
      )}
      {!questions.length && !preview && (
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <Text className="min-w-[200px] flex-1">
              There is nothing to hand in here. Tick it off once you've done it.
            </Text>
            <Button
              variant={page.state?.done_at ? "soft" : "primary"}
              onClick={() => void tick.run({ item: item.id, done: !page.state?.done_at })}
            >
              {page.state?.done_at ? "Not done after all" : "Mark as done"}
            </Button>
          </div>
        </Card>
      )}
      <ItemPosts
        course={course}
        item={item}
        posts={posts}
        readOnly={preview || !!item.gone_at}
        onJump={(p) => {
          const k = item.attachments.findIndex((a) => a.hash === p.anchor?.file);
          if (k < 0) return;
          setJump((j) => ({ id: p.id, key: (j?.key ?? 0) + 1 }));
          setPdf(k);
        }}
      />
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={`${plural(open.length, "question has", "questions have")} no answer`}
        footer={
          <>
            <Button variant="soft" onClick={() => setAsking(false)}>
              Keep working
            </Button>
            <Button variant="primary" onClick={() => void finish()}>
              Finish anyway
            </Button>
          </>
        }
      >
        <Text>{`Still empty: ${open.map(([, n]) => n).join(", ")}. ${item.results === "now" ? "You'll see the answers right after, so you can't change yours later." : "You can take it back and change it until it has been marked."}`}</Text>
      </Dialog>
      {dialog}
    </div>
  );
}

/** Where finished work is now, what it got, and what is left to do. */
function Outcome({ page, onReopen }: { page: ItemPage; onReopen: () => void }) {
  const { course, item, submission, mark, score, questions } = page;
  const { sync } = useCourses();
  const sent = submission!.sent_at;
  const online = !!course.online_at;
  const late = isLate(item.on_date, submission!.submitted_at);
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        {score && questions.length > 0 && (
          <span className="font-display text-[2.2rem] leading-none font-extrabold tabular-nums">
            {fmtScore(score.total)}
            <span className="text-[1.1rem] text-gray">{` / ${fmtScore(score.max)}`}</span>
          </span>
        )}
        <div className="grid min-w-[220px] flex-1 gap-1">
          <Text className="font-bold">
            {mark
              ? "Marked and returned"
              : online
                ? sent
                  ? "Handed in"
                  : "Finished, but not sent yet"
                : sent
                  ? "In the hand-in file you saved"
                  : "Finished, but still only in this browser"}
          </Text>
          <Text variant="muted">
            {mark
              ? `Returned ${ago(mark.returned_at!)}.`
              : online
                ? sent
                  ? `It reached your instructor ${ago(sent)}.`
                  : sync.phase === "connecting"
                    ? "Sending it now…"
                    : "It goes out by itself as soon as this page is online and you are signed in."
                : sent
                  ? "Your instructor has it once you've sent them that file."
                  : "Save the hand-in file and send it to your instructor."}
            {late && " It was finished after the due date."}
          </Text>
          {score && score.waiting > 0 && (
            <Text variant="hint">{`${plural(score.waiting, "question is", "questions are")} still to be marked by your instructor.`}</Text>
          )}
          {!score && <Text variant="hint">Your marks appear here when your instructor returns them.</Text>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!online && !mark && <HandinButton course={course.id} />}
          {item.results === "later" && !mark && (
            <Button variant="ghost" onClick={onReopen}>
              Take it back
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
