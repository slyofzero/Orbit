// Which Orbit tab is being looked at. Every tab in view holds a shared lock, so a tab in the background can ask whether
// the user is in another one (components/focus/FocusFloat.tsx, the "you have been away" guard).

const NAME = "orbit-in-view";

/** Says this tab is in view; call what it returns once it isn't. */
export function holdInView(): () => void {
  if (typeof navigator === "undefined" || !navigator.locks) return () => {};
  let release = () => {};
  const until = new Promise<void>((r) => (release = r));
  void navigator.locks.request(NAME, { mode: "shared" }, () => until).catch(() => {});
  return () => release();
}

/** Asked from a tab in the background: is another Orbit tab in view? */
export async function anotherTabInView(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.locks) return false;
  try {
    const { held } = await navigator.locks.query();
    return held?.some((l) => l.name === NAME) ?? false;
  } catch {
    return false;
  }
}
