// Every keyboard shortcut in Orbit, in one list: Settings → Hotkeys shows it, and the Settings gear shows its keys in
// a Tooltip when you hover it (the owner wants hover hints only there for now). A shortcut is written as keys joined
// by "+", with "Mod" for Ctrl (Cmd on a Mac): "Mod+," opens Settings. When you add a shortcut anywhere, add it here
// too (`bun run check` tests this file).
//
// The handlers stay where they act (AppFrame for Settings, RichEditor, VideoClip); this list is what the user reads.

export type Hotkey = { keys: string[]; does: string };
export type HotkeyGroup = { title: string; where: string; keys: Hotkey[] };

/** Opens the Settings dialog, from any page except a mock test. */
export const SETTINGS_KEY = "Mod+,";

/** Plays or stops the ambient sounds (lib/ambient.ts), from any page except a mock test, strict practice included. */
export const SOUND_KEY = "Mod+.";

export const HOTKEYS: HotkeyGroup[] = [
  {
    title: "Anywhere",
    where: "On every page except a mock test.",
    keys: [
      { keys: [SETTINGS_KEY], does: "Open Settings" },
      { keys: [SOUND_KEY], does: "Play or stop the ambient sounds" },
    ],
  },
  {
    title: "Writing notes and questions",
    where: "While typing in a formatted text box (the one with a toolbar).",
    keys: [
      { keys: ["Mod+B"], does: "Bold" },
      { keys: ["Mod+I"], does: "Italic" },
      { keys: ["Mod+U"], does: "Underline" },
      { keys: ["Mod+K"], does: "Add a link" },
      { keys: ["Mod+M"], does: "Add maths (LaTeX)" },
      { keys: ["Mod+E"], does: "Inline code" },
      { keys: ["Mod+Z"], does: "Undo" },
    ],
  },
  {
    title: "Videos",
    where: "After you click a video in Orbit's player.",
    keys: [
      { keys: ["Space", "K"], does: "Play or pause" },
      { keys: ["J", "L"], does: "Back or forward 10 seconds" },
      { keys: ["Left", "Right"], does: "Back or forward 5 seconds" },
      { keys: ["Up", "Down"], does: "Volume up or down" },
      { keys: ["0", "9"], does: "Jump to 0% … 90% of the video" },
      { keys: ["P"], does: "Back to the start of the part you are in" },
      { keys: ["Shift+N", "Shift+P"], does: "Next or previous part" },
      { keys: ["M"], does: "Mute or unmute" },
      { keys: ["F"], does: "Fullscreen" },
      { keys: ["C"], does: "Captions on or off" },
      { keys: ["+", "-"], does: "Bigger or smaller captions (50% to 200%)" },
      { keys: ["<", ">"], does: "Slower or faster" },
    ],
  },
];

const NAMES: Record<string, string> = { Left: "←", Right: "→", Up: "↑", Down: "↓" };

/** True on a Mac, where "Mod" is Cmd. Pass the platform string (navigator.userAgent) so it can be tested. */
export function isMac(agent: string): boolean {
  return /Mac|iPhone|iPad/.test(agent);
}

/** The keys as the user presses them: "Mod+," → "Ctrl+," (or "Cmd+," on a Mac); "Left" → "←". */
export function keyText(keys: string, mac = false): string {
  return keys
    .split(/\+(?=.)/)
    .map((k) => (k === "Mod" ? (mac ? "Cmd" : "Ctrl") : (NAMES[k] ?? k)))
    .join("+");
}

/** Whether a key press is this shortcut. Only "Mod+<key>" shortcuts are matched here (the global ones); Shift and
 *  Alt must be up, so Ctrl+Shift+, is free for the browser. */
export function pressed(
  e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean },
  keys: string,
  mac = false,
): boolean {
  const m = /^Mod\+(.+)$/.exec(keys);
  if (!m || e.altKey || e.shiftKey) return false;
  const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  return mod && e.key.toLowerCase() === m[1].toLowerCase();
}
