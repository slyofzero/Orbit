"use client";
// Manage pack → add or edit one question. Saving runs the same checks as an import (manage.saveQuestion),
// so a broken question can't be saved. Unsaved changes are never lost without asking. Validation messages
// stay right beside the field they belong to.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SuspendBarsIcon } from "@/components/manage/TypeIcon";
import { IconRefresh, IconTrash } from "@/components/icons";
import {
  Button,
  Callout,
  CopyButton,
  Dialog,
  Disclosure,
  Pill,
  RichEditor,
  Text,
  TextField,
  useToast,
} from "@/components/ui";
import { ImageProvider, useImageResolver } from "@/components/utils";
import { useAddImage } from "@/components/app/ImageStore";
import { FixQuestionDialog } from "@/components/manage/FixQuestionDialog";
import { QuestionAnswerFields } from "@/components/manage/QuestionAnswerFields";
import { EMPTY_FIELD_ERRORS, splitFieldErrors } from "@/components/manage/questionErrors";
import { NEW_SECTION, QuestionMetaCard } from "@/components/manage/QuestionMetaCard";
import { QuestionPreview } from "@/components/manage/QuestionPreview";
import type { Overview } from "@/components/manage/QuestionsPanel";
import { SuspendDialog, useRestoreQuestion } from "@/components/manage/SuspendDialog";
import { useMutation, useQuery } from "@/lib/db/client";
import { hashImage, imageHashes, imageRef } from "@/lib/images";
import { changeType, emptyForm, formOf, type QuestionForm } from "@/lib/manage";
import { editPrompt } from "@/lib/prompts/editPrompt";
import { LIMITS } from "@/lib/questionFile";
import { suspendLabel } from "@/lib/suspend";
import type { QuestionType } from "@/types/tables";

const CLOSE_MS = 200; // Dialog's fade-out

const snapOf = (form: QuestionForm, where: string, section: string, newSection: string) =>
  JSON.stringify({ form, where, section, newSection });

export function QuestionEditor({
  overview,
  id,
  preset,
  startType,
  startFixing = false,
  onClose,
  onSaved,
}: {
  overview: Overview;
  id: string | null;
  preset?: { mockId: string; sectionId: string | null };
  startType?: QuestionType;
  startFixing?: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [open, setOpen] = useState(!startFixing); // from Fix with AI the form stays hidden until Fill the boxes
  const shown = useRef(!startFixing); // the same, for the pop-up's delayed onClose
  const { data: loaded } = useQuery("manage.question", { id: id ?? "" });
  const save = useMutation("manage.saveQuestion");
  const remove = useMutation("manage.removeQuestion");
  const toast = useToast();
  const restore = useRestoreQuestion();
  const addImage = useAddImage();
  const parentResolve = useImageResolver();
  const stagedImages = useRef(new Map<string, { file: File; url: string }>());
  const [stagedVersion, setStagedVersion] = useState(0);
  const [savingImages, setSavingImages] = useState(false);

  const initialWhere = preset ? `mock:${preset.mockId}` : "practice";
  const initialSection = preset?.sectionId != null ? String(preset.sectionId) : "";
  const [form, setForm] = useState<QuestionForm>(() =>
    changeType(emptyForm(overview.topics[0]?.id ?? ""), startType ?? "mcq"),
  );
  const [where, setWhere] = useState(initialWhere);
  const [section, setSection] = useState(initialSection);
  const [newSection, setNewSection] = useState("");
  const [baseline, setBaseline] = useState(() =>
    id === null
      ? snapOf(
          changeType(emptyForm(overview.topics[0]?.id ?? ""), startType ?? "mcq"),
          initialWhere,
          initialSection,
          "",
        )
      : "",
  );
  const [ready, setReady] = useState(id === null);
  const [errors, setErrors] = useState<string[]>([]);
  const [fixing, setFixing] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    const map = stagedImages.current;
    return () => map.forEach((entry) => URL.revokeObjectURL(entry.url));
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const resolveStaged = useMemo(
    () => (hash: string) => stagedImages.current.get(hash)?.url ?? parentResolve(hash),
    [parentResolve, stagedVersion],
  );

  const stageCrop = useCallback(async (file: File) => {
    const hash = await hashImage(new Uint8Array(await file.arrayBuffer()));
    if (!stagedImages.current.has(hash)) {
      stagedImages.current.set(hash, { file, url: URL.createObjectURL(file) });
    }
    setStagedVersion((n) => n + 1);
    return imageRef(hash);
  }, []);

  useEffect(() => {
    if (ready || !loaded) return;
    const loadedForm = formOf(loaded.question, loaded.detail, loaded.tags);
    const loadedWhere = loaded.place && loaded.question.pool === "mock" ? `mock:${loaded.place.mockId}` : "practice";
    const loadedSection = loaded.place && loaded.question.pool === "mock" ? String(loaded.place.sectionId) : "";
    setForm(loadedForm);
    setWhere(loadedWhere);
    setSection(loadedSection);
    setBaseline(snapOf(loadedForm, loadedWhere, loadedSection, ""));
    setReady(true);
    if (startFixing) setFixing(true);
  }, [loaded, ready, startFixing]);

  // nothing to fix: the form says the question is gone
  useEffect(() => {
    if (startFixing && !ready && loaded === null) setOpen(true);
  }, [startFixing, ready, loaded]);

  const forceClose = () => {
    setConfirmLeave(false);
    setOpen(false);
    setTimeout(onClose, CLOSE_MS);
  };
  const dirty = ready && baseline !== "" && snapOf(form, where, section, newSection) !== baseline;
  const requestClose = () => {
    if (dirty && !deleting) setConfirmLeave(true);
    else forceClose();
  };

  const updateForm = (updater: (f: QuestionForm) => QuestionForm) => {
    setForm(updater);
    if (errors.length) setErrors([]);
  };

  const mock = where.startsWith("mock:") ? overview.mocks.find((m) => m.id === where.slice(5)) : undefined;
  const sections = mock?.sections ?? [];
  const sectionValue = sections.length === 0 ? NEW_SECTION : section || String(sections[0].id);
  const gone = id !== null && loaded === null && !deleting;
  const suspended = !!loaded && loaded.question.suspended_at !== null;
  const bookmarked = !!loaded && loaded.question.bookmarked_at !== null;
  const fieldErrors = useMemo(() => (errors.length ? splitFieldErrors(errors) : EMPTY_FIELD_ERRORS), [errors]);

  const submit = async () => {
    if (savingImages || save.pending) return;
    if (addImage && stagedImages.current.size > 0) {
      const used = new Set(imageHashes([form.text, form.explanation, ...form.options]));
      setSavingImages(true);
      try {
        for (const [hash, entry] of stagedImages.current) {
          if (used.has(hash)) await addImage(entry.file);
        }
      } catch (err) {
        setErrors([err instanceof Error ? err.message : "Could not save the cropped picture."]);
        return;
      } finally {
        setSavingImages(false);
      }
    }
    const target = mock
      ? { mockId: mock.id, sectionId: sectionValue === NEW_SECTION ? null : sectionValue, newSection }
      : null;
    const r = await save.run({ id, form, target });
    if (!r) return;
    if (!r.ok) return setErrors(r.errors);
    setErrors([]);
    setOpen(false);
    onSaved(r.id);
    setTimeout(onClose, CLOSE_MS);
  };

  const prompt = () =>
    editPrompt(
      form,
      loaded
        ? {
            suspended: suspended ? suspendLabel(loaded.question.suspend_reason) : null,
            bookmarked,
            bookmarkNote: loaded.question.bookmark_note,
          }
        : undefined,
    );

  const del = async () => {
    if (!id) return;
    setDeleting(true);
    const r = await remove.run({ id });
    if (!r) return setDeleting(false);
    toast(r.retired ? `Deleted ${id}. Your past answers to it are kept in your stats.` : `Deleted ${id}.`);
    forceClose();
  };

  const footer =
    confirmDelete && !gone ? (
      <>
        <Text as="span" className="mr-auto self-center">
          Delete this question? Past answers stay in your stats. If it is only wrong or a repeat, **Suspend** can be
          undone any time.
        </Text>
        <Button variant="soft" shape="box" disabled={deleting} onClick={() => setConfirmDelete(false)}>
          Keep it
        </Button>
        <Button variant="danger" shape="box" icon={<IconTrash />} loading={deleting} onClick={del}>
          Delete question
        </Button>
      </>
    ) : (
      <>
        {id && (
          <span className="mr-auto flex flex-wrap gap-2">
            <Button
              variant="soft"
              shape="box"
              disabled={!ready || gone || save.pending}
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
            {suspended ? (
              <Button
                variant="soft"
                shape="box"
                icon={<IconRefresh />}
                loading={restore.pending}
                disabled={!ready || gone || save.pending}
                onClick={() => void restore.run(id)}
              >
                Bring back
              </Button>
            ) : (
              <Button
                variant="soft"
                shape="box"
                icon={<SuspendBarsIcon className="size-4" />}
                disabled={!ready || gone || save.pending}
                onClick={() => setSuspending(true)}
              >
                Suspend
              </Button>
            )}
          </span>
        )}
        <Button variant="soft" shape="box" onClick={requestClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          shape="box"
          loading={savingImages || save.pending}
          disabled={!ready || gone}
          onClick={submit}
        >
          {id ? "Save changes" : "Add question"}
        </Button>
      </>
    );

  return (
    <ImageProvider resolve={resolveStaged} add={stageCrop}>
      <Dialog
        size="wide"
        open={open}
        onClose={requestClose}
        title={id ? "Edit question" : "Add a question"}
        footer={footer}
      >
        {gone ? (
          <Text>This question is gone (it was deleted, maybe in another tab).</Text>
        ) : !ready ? (
          <Text variant="muted">Loading…</Text>
        ) : (
          <div className="grid gap-4">
            {id && (
              <div className="flex flex-wrap items-center gap-2">
                <CopyButton size="sm" variant="soft" text={id} label={id} copiedLabel={`Copied ${id}`} />
                {suspended && <Pill tone="amber">{`Suspended: ${suspendLabel(loaded.question.suspend_reason)}`}</Pill>}
                {bookmarked && <Pill tone="blue">Bookmarked</Pill>}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-sheet-2 p-4">
              <div className="grid min-w-0 flex-1 gap-0.5">
                <Text as="span" className="font-semibold">
                  Let an AI chat clean this up
                </Text>
                <Text variant="muted">
                  Broken maths, scan slips, missing pieces. Copy one prompt, paste the reply, and every box here fills
                  at once.
                </Text>
              </div>
              <Button
                variant="soft"
                shape="box"
                size="sm"
                className="bg-sheet! shadow-[inset_0_0_0_2px_var(--gray)]!"
                disabled={!ready || gone}
                onClick={() => setFixing(true)}
              >
                Fix with AI
              </Button>
            </div>

            {notes && (
              <Disclosure title="The AI's notes (they may talk about the answer)">
                <Text as="div" block>
                  {notes}
                </Text>
              </Disclosure>
            )}

            {suspended && (
              <Callout tone="info" title={`Suspended: ${suspendLabel(loaded.question.suspend_reason)}`}>
                It isn&apos;t asked in new mock tests and doesn&apos;t count in your plan or stats. Press **Bring back**
                below to use it again.
              </Callout>
            )}

            <QuestionMetaCard
              overview={overview}
              form={form}
              isExisting={id !== null}
              where={where}
              sectionValue={sectionValue}
              newSection={newSection}
              sections={sections}
              hasMock={!!mock}
              errors={fieldErrors}
              onForm={updateForm}
              onWhere={(v) => {
                setWhere(v);
                setSection("");
                setNewSection("");
              }}
              onSection={setSection}
              onNewSection={setNewSection}
            />

            <div className="grid gap-2">
              <RichEditor
                label="Question"
                onAddImage={addImage}
                hint="Markdown works, and maths goes between dollar signs."
                rows={5}
                value={form.text}
                onChange={(v) => updateForm((f) => ({ ...f, text: v }))}
              />
              {fieldErrors.text && <Text variant="error">{fieldErrors.text}</Text>}
              <QuestionPreview
                text={form.text}
                emptyHint="Type a question to see it here."
                onChange={(v) => updateForm((f) => ({ ...f, text: v }))}
              />
            </div>

            <QuestionAnswerFields form={form} errors={fieldErrors} onForm={updateForm} />

            <div className="grid gap-2">
              <RichEditor
                onAddImage={addImage}
                label={form.type === "code" ? "Model answer and explanation" : "Explanation"}
                rows={4}
                value={form.explanation}
                onChange={(v) => updateForm((f) => ({ ...f, explanation: v }))}
              />
              {fieldErrors.explanation && <Text variant="error">{fieldErrors.explanation}</Text>}
              <QuestionPreview
                text={form.explanation}
                onChange={(v) => updateForm((f) => ({ ...f, explanation: v }))}
              />
            </div>

            <TextField
              label="Tags"
              hint={`Separate them with commas. At most ${LIMITS.tags} general skills like formula or trap.`}
              placeholder="formula, trap"
              value={form.tags}
              error={fieldErrors.tags}
              onChange={(e) => updateForm((f) => ({ ...f, tags: e.target.value }))}
            />

            {fieldErrors.other.length > 0 && (
              <div role="alert">
                <Callout tone="warn" title="Fix this first:">
                  <ul className="m-0 grid gap-1 pl-5">
                    {fieldErrors.other.map((e) => (
                      <li key={e}>
                        <Text as="span">{e}</Text>
                      </li>
                    ))}
                  </ul>
                </Callout>
              </div>
            )}
          </div>
        )}
      </Dialog>

      {confirmLeave && (
        <Dialog
          open
          onClose={() => setConfirmLeave(false)}
          title="Leave without saving?"
          footer={
            <>
              <Button variant="soft" shape="box" onClick={() => setConfirmLeave(false)}>
                Keep editing
              </Button>
              <Button variant="danger" shape="box" onClick={forceClose}>
                Leave
              </Button>
            </>
          }
        >
          <Text>Your changes to this question will be lost.</Text>
        </Dialog>
      )}

      {fixing && (
        <FixQuestionDialog
          form={form}
          prompt={prompt}
          onFill={(patch, n) => {
            updateForm((f) => ({ ...f, ...patch }));
            setNotes(n);
            shown.current = true;
            setOpen(true);
          }}
          onClose={() => {
            setFixing(false);
            if (!shown.current) onClose(); // closed without filling: no form to go back to
          }}
        />
      )}

      {id && suspending && (
        <SuspendDialog id={id} unsaved={dirty} onClose={() => setSuspending(false)} onSuspended={forceClose} />
      )}
    </ImageProvider>
  );
}
