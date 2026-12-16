"use client";
// "Study style" (the Planner's header, above the week strip): the user's own words about how a routine should be
// built (study sources, techniques, session lengths, anything), edited in a dialog at any time and saved as the
// setting `routine_style` (lib/settings.ts, so it stays and a backup carries it). Every routine prompt carries it
// (lib/prompts/routinePrompt.ts), where it wins over the prompt's own defaults.
// The same dialog sets how videos in Orbit start (components/ui/VideoClip.tsx): speed, captions on or off and
// caption size (settings video_speed, video_captions, video_caption_size). Save stores all of them together.
// Settings → Study shows and changes the same settings (components/settings/SettingsDialog.tsx).

import { useState } from "react";
import {
  Button,
  Dialog,
  Divider,
  Dropdown,
  Segmented,
  Switch,
  TextArea,
  Text,
  Tooltip,
  useToast,
} from "@/components/ui";
import { IconPencil } from "@/components/icons";
import { useMutation, useQuery } from "@/lib/db/client";
import { ROUTINE_STYLE_MAX } from "@/lib/settings";
import { CAPTION_SIZES, RATES, rateLabel } from "@/lib/video";

type VideoChoices = { video_speed: string; video_captions: string; video_caption_size: string };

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
  const savedVideo: VideoChoices = {
    video_speed: settings?.video_speed ?? "1",
    video_captions: settings?.video_captions ?? "off",
    video_caption_size: settings?.video_caption_size ?? "0",
  };
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [video, setVideo] = useState<VideoChoices>(savedVideo);
  const videoDirty = (Object.keys(video) as (keyof VideoChoices)[]).some((k) => video[k] !== savedVideo[k]);
  const styleDirty = draft.trim() !== saved;
  const dirty = styleDirty || videoDirty;

  const start = () => {
    setDraft(saved);
    setVideo(savedVideo);
    setOpen(true);
  };
  const save = async () => {
    const r = await set.run({ values: { routine_style: draft, ...video } });
    if (!r) return;
    if (!r.ok) return toast(r.error, "error");
    setOpen(false);
    toast(
      styleDirty
        ? draft.trim()
          ? "Saved. Every routine prompt now carries your study style."
          : "Study style cleared."
        : "Saved. Videos start this way from now on.",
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
            How every video in a routine starts. You can still change it while one plays (the gear in the player).
          </Text>
          <div className="grid min-w-0 gap-4 min-[700px]:grid-cols-[200px_minmax(0,1fr)] min-[700px]:items-start">
            <Dropdown
              label="Speed"
              options={RATES.map((r) => ({ value: String(r), label: rateLabel(r) }))}
              value={video.video_speed}
              onChange={(v) => setVideo({ ...video, video_speed: v })}
            />
            <div className="grid min-w-0 justify-items-start gap-2.5">
              <Switch
                checked={video.video_captions === "on"}
                onChange={(on) => setVideo({ ...video, video_captions: on ? "on" : "off" })}
                label={
                  video.video_captions === "on" ? "Captions on when a video starts" : "Captions off when a video starts"
                }
              />
              <Segmented
                label="Caption size"
                size="sm"
                segments={CAPTION_SIZES.map((c) => ({ value: String(c.size), label: c.label }))}
                value={video.video_caption_size}
                onChange={(v) => setVideo({ ...video, video_caption_size: v })}
              />
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
}
