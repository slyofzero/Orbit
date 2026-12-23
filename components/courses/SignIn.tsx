"use client";
// Signing in, for online courses only: Orbit's own accounts, a username and a password (lib/courses/server/accounts.ts).
// Nothing else in Orbit has an account, and the dialog says so.

import { useState } from "react";
import { Button, Callout, Dialog, Text, TextField } from "@/components/ui";
import { useCourses, useCourseUser } from "@/components/courses/CoursesProvider";
import { showRecovery } from "@/components/courses/RecoveryCode";
import { asOnline } from "@/lib/courses/sync";
import { MIN_PASSWORD, USERNAME } from "@/lib/courses/wire";

type Way = "sign-in" | "create" | "recover";
const TITLE: Record<Way, string> = { "sign-in": "Sign in", create: "Make an account", recover: "Forgot the password" };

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
  const [way, setWay] = useState<Way>("sign-in");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const go = (next: Way) => {
    setWay(next);
    setPassword("");
    setProblem(null);
  };
  const name = username.trim().toLowerCase();
  const fresh = way !== "sign-in"; // a new password is chosen
  const run = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const { recovery } =
        way === "recover"
          ? await api.service.recover({ username: name, code, password })
          : await api.service.signIn({ username: name, password, create: way === "create" });
      if (recovery) showRecovery(recovery);
      setCode("");
      go("sign-in");
      onClose();
      onDone?.();
    } catch (e) {
      setProblem(asOnline(e).message);
    } finally {
      setBusy(false);
    }
  };
  const signOut = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await api.service.signOut();
    } catch (e) {
      setProblem(asOnline(e).message);
    } finally {
      setBusy(false);
    }
  };
  const said = problem && (
    <div role="alert">
      <Callout tone="warn">{problem}</Callout>
    </div>
  );

  return (
    <Dialog open={open} onClose={onClose} title={user ? "Your account" : TITLE[way]}>
      {api.service.kind === "off" ? (
        <NotConnected />
      ) : user ? (
        <div className="grid gap-4">
          <Text>{`You are signed in as **${user.name}**.`}</Text>
          {said}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="soft" loading={busy} onClick={() => void signOut()}>
              Sign out
            </Button>
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4">
          <Text>
            {way === "recover"
              ? "Type the recovery code you got when you made the account, and choose a new password."
              : `${why}, Orbit has to know it is really you. Only online courses use an account: your plans, notes and stats stay in this browser.`}
          </Text>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void run();
            }}
          >
            <TextField
              label="Username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={30}
              hint={way === "create" ? "3 to 30 letters, digits, dots, dashes or underscores." : undefined}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            {way === "recover" && (
              <TextField
                label="Recovery code"
                autoComplete="off"
                spellCheck={false}
                maxLength={40}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            )}
            <TextField
              label={way === "recover" ? "New password" : "Password"}
              type="password"
              autoComplete={fresh ? "new-password" : "current-password"}
              hint={fresh ? `At least ${MIN_PASSWORD} characters.` : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button
              type="submit"
              variant="primary"
              block
              loading={busy}
              disabled={
                !USERNAME.test(name) ||
                password.length < (fresh ? MIN_PASSWORD : 1) ||
                (way === "recover" && !code.trim())
              }
            >
              {way === "create" ? "Make the account" : way === "recover" ? "Set the new password" : "Sign in"}
            </Button>
          </form>
          <div className="flex flex-wrap justify-between gap-2">
            <Button size="sm" variant="ghost" onClick={() => go(way === "sign-in" ? "create" : "sign-in")}>
              {way === "sign-in" ? "I'm new here" : "I have an account"}
            </Button>
            {way === "sign-in" && (
              <Button size="sm" variant="ghost" onClick={() => go("recover")}>
                Forgot the password
              </Button>
            )}
          </div>
          {said}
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
