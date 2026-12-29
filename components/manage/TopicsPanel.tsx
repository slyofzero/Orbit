"use client";
// Question pack → Topics: subjects as long coloured book spines that open to rename the subject,
// rename/rate/delete its topics, plus an Add a topic row below. Renames save when you leave the box.

import { useState } from "react";
import type { Overview } from "@/components/manage/QuestionsPanel";
import { IconChevronDown } from "@/components/icons";
import { Button, Code, Dropdown, Heading, Rich, Table, Text, TextField, useToast, type Column } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { useMutation } from "@/lib/db/client";
import { ratingOf } from "@/lib/practice";
import type { TopicRating } from "@/types/tables";

type Topic = Overview["topics"][number];

const STATUS: { value: TopicRating; label: string }[] = [
  { value: "know", label: "I know it" },
  { value: "shaky", label: "Shaky" },
  { value: "no_idea", label: "No idea" },
];

const NEW_SUBJECT = "__new__";

const SPINE_COLOUR = [
  "bg-brick text-[#fff8ea]",
  "bg-pond text-[#fff8ea]",
  "bg-leaf-dark text-[#fff8ea]",
  "bg-plum text-[#fff8ea]",
  "bg-wood-dark text-[#fff8ea]",
  "bg-brick-dark text-[#fff8ea]",
  "bg-indigo text-[#fff8ea]",
] as const;

const SPINE_INDENT = [
  "min-[900px]:ml-[22px] min-[900px]:mr-0",
  "min-[900px]:ml-[8px] min-[900px]:mr-[14px]",
  "min-[900px]:ml-[17px] min-[900px]:mr-[5px]",
  "min-[900px]:ml-[2px] min-[900px]:mr-[20px]",
  "min-[900px]:ml-[13px] min-[900px]:mr-[9px]",
] as const;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function TopicsPanel({ overview }: { overview: Overview }) {
  const toast = useToast();
  const renameSubject = useMutation("manage.renameSubject");
  const renameTopic = useMutation("manage.renameTopic");
  const rate = useMutation("manage.rateTopic");
  const removeTopic = useMutation("manage.removeTopic");
  const addTopic = useMutation("manage.addTopic");
  const [openId, setOpenId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState(overview.subjects[0]?.id ?? NEW_SUBJECT);
  const [newSubject, setNewSubject] = useState("");
  const [err, setErr] = useState("");
  const useNew = overview.subjects.length === 0 || subject === NEW_SUBJECT;

  const said = (r: { ok: true } | { ok: false; error: string } | undefined) => {
    if (r && !r.ok) toast(r.error, "error");
  };

  const add = async () => {
    const r = await addTopic.run({ subjectId: useNew ? null : subject, newSubject, name });
    if (!r) return;
    if (!r.ok) return setErr(r.error);
    toast(`Added the topic "${name.trim()}".`, "success");
    setName("");
    setNewSubject("");
    setErr("");
  };

  const columns: Column<Topic>[] = [
    { key: "id", header: "Id", cell: (t) => <Code nowrap>{t.id}</Code> },
    {
      key: "name",
      header: "Topic",
      cell: (t) => (
        <TextField
          key={t.name}
          aria-label={`Name of ${t.name}`}
          defaultValue={t.name}
          onBlur={async (e) => {
            const v = e.target.value.trim();
            if (!v || v === t.name) return void (e.target.value = t.name);
            const r = await renameTopic.run({ id: t.id, name: v });
            if (r && !r.ok) e.target.value = t.name;
            said(r);
          }}
        />
      ),
    },
    {
      key: "status",
      header: "How well",
      cell: (t) => (
        <div className="min-w-[140px]">
          <Dropdown
            size="sm"
            value={ratingOf(t.rating)}
            onChange={(v: TopicRating) => void rate.run({ id: t.id, rating: v })}
            options={STATUS}
          />
        </div>
      ),
    },
    { key: "questions", header: "Questions", align: "right", cell: (t) => String(t.questions) },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (t) =>
        t.questions === 0 ? (
          <Button
            size="sm"
            variant="soft"
            loading={removeTopic.pending}
            onClick={async () => said(await removeTopic.run({ id: t.id }))}
          >
            Delete
          </Button>
        ) : (
          <Text as="span" variant="small">
            in use
          </Text>
        ),
    },
  ];

  return (
    <div className="grid gap-4">
      <Text className="text-on-sky-2!">
        Rename subjects and topics here, and say how well you know each one. A rename saves when you leave the box.
      </Text>

      {overview.subjects.length === 0 ? (
        <div className="rounded-[12px] bg-sheet p-6 text-center">
          <Text variant="muted">No subjects yet. Add your first topic below.</Text>
        </div>
      ) : (
        <div className="grid gap-[5px]">
          {overview.subjects.map((s, i) => {
            const topics = overview.topics.filter((t) => t.subject_id === s.id);
            const qCount = topics.reduce((sum, t) => sum + t.questions, 0);
            const isOpen = openId === s.id;
            return (
              <section key={s.id} className={cx("min-w-0", SPINE_INDENT[i % SPINE_INDENT.length], isOpen && "mb-3")}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : s.id)}
                  className={cx(
                    "relative flex min-h-[50px] w-full cursor-pointer items-center gap-3 overflow-hidden pl-[44px] pr-[26px] py-2 text-left shadow-[inset_0_-6px_0_#0000002b,inset_0_5px_0_#ffffff1f] transition-[filter] duration-150 hover:brightness-[1.08] focus-visible:outline-none focus-visible:brightness-[1.08] max-[900px]:pl-[38px] max-[900px]:pr-[18px] max-[900px]:leading-tight",
                    isOpen ? "rounded-t-[7px]" : "rounded-[7px_4px_4px_7px]",
                    SPINE_COLOUR[i % SPINE_COLOUR.length],
                  )}
                >
                  <span aria-hidden="true" className="absolute inset-y-0 left-[18px] w-[6px] bg-[#ffeccb8c]" />
                  <span className="min-w-0 flex-1 break-words font-display text-lg font-semibold leading-snug">
                    <Rich text={s.name} />
                  </span>
                  <span className="shrink-0 whitespace-nowrap font-body text-sm font-medium text-[#fff8eadd] max-[900px]:max-w-[92px] max-[900px]:whitespace-normal max-[900px]:text-right">
                    {`${plural(topics.length, "topic")}, ${plural(qCount, "question")}`}
                  </span>
                  <IconChevronDown
                    className={cx(
                      "size-4 shrink-0 text-[#fff8ea] transition-transform duration-200",
                      isOpen && "rotate-180",
                    )}
                  />
                </button>

                {isOpen && (
                  <div className="grid gap-3 rounded-b-[10px] border border-t-0 border-line bg-sheet p-4 text-ink">
                    <div className="flex flex-wrap items-end gap-3">
                      <TextField
                        key={s.name}
                        label="Subject's name"
                        className="min-w-[200px] flex-[1_1_240px]"
                        defaultValue={s.name}
                        onBlur={async (e) => {
                          const v = e.target.value.trim();
                          if (!v || v === s.name) return void (e.target.value = s.name);
                          const r = await renameSubject.run({ id: s.id, name: v });
                          if (r && !r.ok) e.target.value = s.name;
                          said(r);
                        }}
                      />
                      <span className="mb-2.5 text-sm">
                        <Code nowrap>{s.id}</Code>
                      </span>
                    </div>

                    <Table
                      columns={columns}
                      rows={topics}
                      rowKey={(t) => t.id}
                      empty="No topics in this subject yet."
                    />
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <div className="mt-4 grid gap-2.5">
        <Heading level={3} className="inline-flex items-center gap-2 text-on-sky!">
          <span
            aria-hidden="true"
            className="size-[18px] shrink-0 bg-accent"
            style={{ clipPath: "polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%)" }}
          />
          Add a topic
        </Heading>
        <div className="flex flex-wrap items-center gap-2.5">
          <TextField
            className="min-w-[160px] flex-[1_1_220px]"
            aria-label="Topic name"
            placeholder="Name, e.g. Algebra"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void add();
            }}
          />
          <div className="w-[220px] max-[520px]:w-full">
            <Dropdown
              value={useNew ? NEW_SUBJECT : subject}
              onChange={setSubject}
              options={[
                ...overview.subjects.map((s) => ({ value: s.id, label: s.name })),
                { value: NEW_SUBJECT, label: "New subject…" },
              ]}
            />
          </div>
          {useNew && (
            <TextField
              className="min-w-[160px] flex-[1_1_220px]"
              aria-label="New subject name"
              placeholder="New subject name"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
            />
          )}
          <Button variant="primary" loading={addTopic.pending} onClick={add}>
            Add topic
          </Button>
        </div>
        {err && (
          <Text variant="error" className="text-on-sky!">
            {err}
          </Text>
        )}
        <Text variant="small" className="text-on-sky-2!">
          A topic can only be deleted when no question uses it.
        </Text>
      </div>
    </div>
  );
}
