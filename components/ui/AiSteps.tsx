"use client";
// The two numbered steps every "do this with an AI chat" screen uses.
// Step 1 gives the user a prompt to copy (with optional choices before the buttons, an optional file download,
// a hint, and a lazy "Peek at the prompt" disclosure). Step 2 accepts the pasted reply or a chosen/dropped file
// and shows a live result area below it. Saving belongs to the surrounding dialog.

import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Disclosure } from "@/components/ui/Disclosure";
import { TextArea } from "@/components/ui/Field";
import { FileInput } from "@/components/ui/FileInput";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type AiStepsFile = {
  label: ReactNode;
  onDownload: () => void;
};

function StepBadge({ number }: { number: 1 | 2 }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-display text-lg font-semibold leading-none text-on-accent shadow-[0_0_0_4px_var(--sheet),0_0_0_6px_color-mix(in_srgb,var(--accent)_60%,var(--gray))] min-[900px]:absolute min-[900px]:top-0.5 min-[900px]:left-0"
    >
      {number}
    </span>
  );
}

/** Two numbered steps for AI-chat workflows. Pure UI: never parses JSON or builds prompts. */
export function AiSteps({
  giveTitle = "Give this to an AI chat",
  giveText,
  children,
  prompt,
  file,
  hint,
  pasteTitle = "Paste its reply back",
  pasteText,
  value,
  onChange,
  result,
  placeholder = '{ "format": "…" }',
  accept = ".json,application/json",
  copyLabel = "Copy the AI prompt",
  copiedLabel = "Copied. Paste it into your AI chat",
}: {
  giveTitle?: ReactNode;
  giveText?: ReactNode;
  children?: ReactNode;
  prompt: () => string;
  file?: AiStepsFile;
  hint?: ReactNode;
  pasteTitle?: ReactNode;
  pasteText?: ReactNode;
  value: string;
  onChange: (text: string) => void;
  result?: ReactNode;
  placeholder?: string;
  accept?: string;
  copyLabel?: string;
  copiedLabel?: string;
}) {
  const [peekOpen, setPeekOpen] = useState(false);
  const [peekText, setPeekText] = useState("");
  const [pickedFiles, setPickedFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const dragDepth = useRef(0);

  const handlePeekChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setPeekText(prompt());
    }
    setPeekOpen(nextOpen);
  };

  const handleFileChange = (files: File[]) => {
    setPickedFiles(files);
    const chosen = files[0];
    if (!chosen) return;
    void chosen.text().then((content) => onChange(content));
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current += 1;
    setDragOver(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  };

  const handleDragLeave = () => {
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setDragOver(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragOver(false);
    const dropped = event.dataTransfer.files[0];
    if (!dropped) return;
    setPickedFiles([dropped]);
    void dropped.text().then((content) => onChange(content));
  };

  return (
    <ol className="m-0 grid list-none gap-0 p-0">
      <li className="relative min-w-0 pb-6 min-[900px]:pb-7 min-[900px]:pl-[60px]">
        <span
          aria-hidden="true"
          className="hidden min-[900px]:absolute min-[900px]:top-[52px] min-[900px]:bottom-0 min-[900px]:left-[19px] min-[900px]:block min-[900px]:border-l-[3px] min-[900px]:border-dotted min-[900px]:border-gray"
        />
        <div className="flex items-center gap-3 min-[900px]:block">
          <StepBadge number={1} />
          <Heading level={3} className="min-w-0 flex-1 text-lg font-semibold leading-snug text-ink">
            {txt(giveTitle)}
          </Heading>
        </div>

        <div className="mt-2.5 grid min-w-0 gap-3">
          {giveText && <Text variant="muted">{giveText}</Text>}
          {children}
          <div className="flex flex-wrap items-center gap-3">
            <CopyButton variant="primary" text={prompt} label={copyLabel} copiedLabel={copiedLabel} />
            {file && (
              <Button variant="soft" className="max-[560px]:min-h-[44px]" onClick={file.onDownload}>
                {file.label}
              </Button>
            )}
          </div>
          {hint && <Text variant="hint">{hint}</Text>}
          <Disclosure
            title="Peek at the prompt"
            open={peekOpen}
            onOpenChange={handlePeekChange}
            className="min-w-0"
            bodyClassName="pt-2"
          >
            <pre className="m-0 max-h-[260px] overflow-auto whitespace-pre-wrap wrap-anywhere rounded-[9px] bg-code-bg px-[15px] py-[13px] font-mono text-sm leading-relaxed text-code-fg">
              {peekText}
            </pre>
          </Disclosure>
        </div>
      </li>

      <li className="relative min-w-0 min-[900px]:pl-[60px]">
        <div className="flex items-center gap-3 min-[900px]:block">
          <StepBadge number={2} />
          <Heading level={3} className="min-w-0 flex-1 text-lg font-semibold leading-snug text-ink">
            {txt(pasteTitle)}
          </Heading>
        </div>

        <div className="mt-2.5 grid min-w-0 gap-3">
          {pasteText && <Text variant="muted">{pasteText}</Text>}
          <div
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className="min-w-0"
          >
            <TextArea
              aria-label="The AI's reply"
              spellCheck={false}
              rows={5}
              value={value}
              placeholder={placeholder}
              onChange={(event) => {
                setPickedFiles([]);
                onChange(event.target.value);
              }}
              className={cx(
                "[&_textarea]:font-mono [&_textarea]:text-sm",
                dragOver ? "[&_textarea]:border-accent [&_textarea]:bg-accent-soft" : "[&_textarea]:border-line",
              )}
            />
          </div>
          <FileInput
            accept={accept}
            files={pickedFiles}
            onChange={handleFileChange}
            title="or choose a file"
            description="Drop a file onto the box above or pick one here"
            buttonLabel="Choose a file"
          />
          <div aria-live="polite" className="min-w-0">
            {result}
          </div>
        </div>
      </li>
    </ol>
  );
}
