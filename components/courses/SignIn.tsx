"use client";
// Signing in, for online courses only. Nothing else in Orbit has an account, and the dialog says so.

import { useState } from "react";
import { Button, Callout, Dialog, Divider, Text, TextField, useToast } from "@/components/ui";
import { useCourses, useCourseUser } from "@/components/courses/CoursesProvider";
import { asOnline } from "@/lib/courses/sync";

export function SignInDialog({
  open,
  onClose,
  why,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  /** starts the first sentence, e.g. "To join the course" */
  why: string;
  onDone?: () => void;
}) {
  const { api } = useCourses();
  const user = useCourseUser();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [create, setCreate] = useState(false);
  const [busy, setBusy] = useState<"google" | "password" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const run = async (how: Parameters<typeof api.service.signIn>[0]) => {
    setBusy(how.with);
    setProblem(null);
    try {
      await api.service.signIn(how);
      setPassword("");
      onClose();
      onDone?.();
    } catch (e) {
      setProblem(asOnline(e).message);
    } finally {
      setBusy(null);
    }
  };
  const reset = async () => {
    if (!email.trim()) return setProblem("Type your email first, then press this again.");
    try {
      await api.service.resetPassword(email.trim());
      toast("If that address has an account, an email with a link is on its way.");
    } catch (e) {
      setProblem(asOnline(e).message);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={user ? "Your account" : "Sign in"}>
      {api.service.kind === "off" ? (
        <NotConnected />
      ) : user ? (
        <div className="grid gap-4">
          <Text>{`You are signed in as **${user.name}**${user.email ? ` (${user.email})` : ""}.`}</Text>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="soft"
              onClick={async () => {
                await api.service.signOut();
              }}
            >
              Sign out
            </Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4">
          <Text>{`${why}, Orbit has to know it is really you. Only online courses use an account: your plans, notes and stats stay in this browser.`}</Text>
          <Button variant="primary" block loading={busy === "google"} onClick={() => void run({ with: "google" })}>
            Continue with Google
          </Button>
          <Divider />
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void run({ with: "password", email: email.trim(), password, create });
            }}
          >
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label="Password"
              type="password"
              autoComplete={create ? "new-password" : "current-password"}
              hint={create ? "At least 8 characters." : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button
              type="submit"
              variant="secondary"
              loading={busy === "password"}
              disabled={!email.trim() || password.length < (create ? 8 : 1)}
            >
              {create ? "Make an account" : "Sign in with email"}
            </Button>
          </form>
          <div className="flex flex-wrap justify-between gap-2">
            <Button size="sm" variant="ghost" onClick={() => setCreate(!create)}>
              {create ? "I have an account" : "I'm new here"}
            </Button>
            {!create && (
              <Button size="sm" variant="ghost" onClick={() => void reset()}>
                Forgot the password
              </Button>
            )}
          </div>
          {problem && (
            <div role="alert">
              <Callout tone="warn">{problem}</Callout>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

/** Shown wherever something online is offered and this copy of Orbit has no online part. */
export function NotConnected() {
  return (
    <Callout tone="info" title="Online courses aren't connected yet">
      <Text as="div" block>
        {
          "This copy of Orbit has no online space of its own, so courses travel as **files**: the instructor saves one and sends it, and it opens here. Everything else works the same.\n\nIf you run this Orbit yourself, the steps are in `docs/FIREBASE_SETUP.md`."
        }
      </Text>
    </Callout>
  );
}
