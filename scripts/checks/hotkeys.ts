// check.ts section: hotkeys (the list Settings → Hotkeys shows, key labels, matching Mod+key). Run: bun run check
import { HOTKEYS, SETTINGS_KEY, isMac, keyText, pressed } from "@/lib/hotkeys";
import { ok } from "@/scripts/checks/helpers";

console.log("hotkeys");

const ev = (
  key: string,
  o: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {},
) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...o,
});

ok(keyText("Mod+,") === "Ctrl+,", "Mod is Ctrl off a Mac");
ok(keyText("Mod+,", true) === "Cmd+,", "Mod is Cmd on a Mac");
ok(keyText("Left") === "←" && keyText("Down") === "↓", "arrow keys show as arrows");
ok(keyText("+") === "+", "a lone + stays a +");
ok(keyText("Mod++") === "Ctrl++", "Mod with the + key");

ok(isMac("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)") && !isMac("Mozilla/5.0 (Windows NT 10.0; Win64)"), "isMac");

ok(pressed(ev(",", { ctrlKey: true }), SETTINGS_KEY), "Ctrl+, opens Settings");
ok(!pressed(ev(",", { metaKey: true }), SETTINGS_KEY), "Cmd+, is not Ctrl+, off a Mac");
ok(pressed(ev(",", { metaKey: true }), SETTINGS_KEY, true), "Cmd+, on a Mac");
ok(!pressed(ev(",", { ctrlKey: true }), SETTINGS_KEY, true), "Ctrl+, is not the Mac shortcut");
ok(!pressed(ev(",", { ctrlKey: true, shiftKey: true }), SETTINGS_KEY), "Shift held: not the shortcut");
ok(!pressed(ev(",", { ctrlKey: true, altKey: true }), SETTINGS_KEY), "Alt held: not the shortcut");
ok(!pressed(ev(","), SETTINGS_KEY), "a bare comma is just a comma");
ok(pressed(ev("B", { ctrlKey: true }), "Mod+b"), "letters match in any case");
ok(!pressed(ev("b", { ctrlKey: true }), "B"), "only Mod+ shortcuts are matched");

const all = HOTKEYS.flatMap((g) => g.keys);
ok(
  HOTKEYS.every((g) => g.title && g.where && g.keys.length > 0),
  "every group has a title, a place and keys",
);
ok(
  all.every((h) => h.does && h.keys.length > 0 && h.keys.every((k) => k.length > 0)),
  "every hotkey says what it does",
);
ok(
  all.some((h) => h.keys.includes(SETTINGS_KEY)),
  "the Settings shortcut is listed",
);
for (const g of HOTKEYS) {
  const seen = g.keys.flatMap((h) => h.keys);
  ok(new Set(seen).size === seen.length, `no key twice in "${g.title}"`);
}
