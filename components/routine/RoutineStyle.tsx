"use client";
// "Study style" (the Planner's header, above the week strip): the user's own words about how a routine should be
// built (study sources, techniques, session lengths, anything), edited in a dialog at any time and saved as the
// setting `routine_style` (lib/settings.ts, so it stays and a backup carries it). Every routine prompt carries it
// (lib/prompts/routinePrompt.ts), where it wins over the prompt's own defaults.
// The same dialog shows Settings → Videos (components/settings/VideoSettings.tsx): how videos in Orbit start (speed,
// captions, caption size, full screen). Those save the moment they change; Save is only for the text.
// Settings → Study shows and changes the same study style (components/settings/SettingsDialog.tsx).

import { useState } from "react";
import { Button, Dialog, Divider, TextArea, Text, Tooltip, useToast } from "@/components/ui";
import { IconPencil } from "@/components/icons";
import { VideoSettings } from "@/components/settings/VideoSettings";
import { useMutation, useQuery } from "@/lib/db/client";
import { ROUTINE_STYLE_MAX } from "@/lib/settings";

/** The study style box's placeholder (also in Settings → Study). */
export const STUDY_STYLE_EXAMPLE = `For example:
- Sources: NPTEL and MIT OCW lectures first, then 3Blue1Brown for intuition. No Shorts.
- Technique: active recall. After every topic, explain it out loud (Feynman), then do the questions.
- Sessions: 50 minutes on, 10 off. Hardest topic in the morning.
- Questions: timed, the way the exam is. Redo every wrong one at the end of the day.`;

/** The header button and its dialog. */
export function StudyStyleButton() {
  const toast = useToast();
  const settings = useQuery("settings.all").data;
  const set = useMutation("settings.setMany");
  const saved = settings?.routine_style ?? "";
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const dirty = draft.trim() !== saved;

  const start = () => {
    setDraft(saved);
    setOpen(true);
  };
  const save = async () => {
    const r = await set.run({ values: { routine_style: draft } });
    if (!r) return;
    if (!r.ok) return toast(r.error, "error");
    setOpen(false);
    toast(
      draft.trim() ? "Saved. Every routine prompt now carries your study style." : "Study style cleared.",
      "success",
    );
  };

  return (
    <>
      <Tooltip
        placement="bottom"
        content={
          saved
            ? "How you like to study, in your words. Every routine prompt carries it. Click to change it."
            : "Tell the AI how **you** like to study: sources, techniques, session lengths. Every routine prompt carries it."
        }
      >
        <Button variant="soft" icon={<IconPencil />} onClick={start} disabled={!settings}>
          {saved ? "Study style" : "Set your study style"}
        </Button>
      </Tooltip>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Your study style"
        size="wide"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!dirty} loading={set.pending} onClick={save}>
              Save
            </Button>
          </>
        }
      >
        <div className="grid min-w-0 gap-2.5">
          <Text variant="muted">
            Tell the AI how **you** like to study: the sources you trust, your techniques, how long you focus, how you
            like to practise. Every routine prompt carries it, and it wins over the prompt's own defaults. It stays
            until you change it here.
          </Text>
          <TextArea
            aria-label="How you like to study"
            rows={9}
            maxLength={ROUTINE_STYLE_MAX}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={STUDY_STYLE_EXAMPLE}
          />
          <Text variant="hint" className="text-right tabular-nums">{`${draft.length} / ${ROUTINE_STYLE_MAX}`}</Text>

          <Divider />
          <Text variant="caption">Videos in Orbit</Text>
          <Text variant="muted">
            How every video in Orbit starts. These save the moment you change them (also in Settings → Videos), and you
            can still change them while a video plays (the gear in the player).
          </Text>
          {settings && <VideoSettings s={settings} />}
        </div>
      </Dialog>
    </>
  );
}
