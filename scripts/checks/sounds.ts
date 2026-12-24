// check.ts section: ambient sounds (lib/sounds.ts): the library, the settings and the loop. Run: bun run check
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { SETTING_DEFAULTS, checkSetting } from "@/lib/settings";
import { MIX_MAX, SOUNDS, SOUND_GROUPS, loopChannel, mixName, readMix, tapSound, volumeGain } from "@/lib/sounds";
import { ok } from "@/scripts/checks/helpers";

console.log("ambient sounds");
{
  const dir = join(import.meta.dir, "..", "..", "public", "sounds");
  const ids = SOUNDS.map((s) => s.id);
  ok(new Set(ids).size === ids.length, "every sound has its own id");
  ok(
    ids.every((id) => existsSync(join(dir, `${id}.mp3`)) && statSync(join(dir, `${id}.mp3`)).size < 1_000_000),
    "…and a file under 1 MB",
  );
  ok(
    readdirSync(dir).every((f) => ids.includes(f.replace(/\.mp3$/, ""))),
    "no file is left over",
  );
  ok(
    SOUND_GROUPS.every((g) => SOUNDS.some((s) => s.group === g.id)),
    "no group is empty",
  );
  ok(
    SOUNDS.every(
      (s) => (s.group === "recorded" ? !!s.source : true) && (!s.source || s.source.url.startsWith("https://")),
    ),
    "recordings say where they are from",
  );

  ok(readMix(SETTING_DEFAULTS.sounds)?.length === 1, "the default is a sound");
  ok(readMix("light-rain,deep-space")?.join() === "light-rain,deep-space", "a mix is read");
  ok(
    ["", "nope", "ocean,ocean", ids.slice(0, MIX_MAX + 1).join()].every((t) => readMix(t) === null) &&
      !!checkSetting("sounds", "nope").error,
    "unknown, doubled or too many sounds are refused",
  );
  ok(
    checkSetting("sound_volume", "0").value === "0" && !!checkSetting("sound_volume", "101").error,
    "the volume is 0 to 100",
  );
  ok(mixName(["ocean", "wind", "nebula"]) === "Ocean waves, Night wind and Nebula", "a mix in words");

  const say = (r: { mix: string[]; playing: boolean }) => `${r.playing} ${r.mix.join()}`;
  ok(say(tapSound(["ocean", "wind"], false, "wind", true)) === "true wind", "from silence a click plays just that one");
  ok(say(tapSound(["ocean"], true, "wind", false)) === "true wind", "one at a time: the new one takes over");
  ok(say(tapSound(["ocean"], true, "wind", true)) === "true ocean,wind", "mixing: it joins in");
  ok(say(tapSound(["ocean", "wind", "sun"], true, "stream", true)) === "true wind,sun,stream", "…up to three");
  ok(say(tapSound(["ocean", "wind"], true, "ocean", true)) === "true wind", "a playing one stops");
  ok(say(tapSound(["ocean"], true, "ocean", true)) === "false ocean", "the last one stops all, and is remembered");
  ok(volumeGain(0) === 0 && volumeGain(50) < volumeGain(100) / 2, "the volume runs from silent, finer at the low end");

  // a slow sine, cut anywhere: the end of the loop runs on into its start
  const x = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 37));
  const l = loopChannel(x, 200, 10);
  ok(l.length === 1000 - 20 - 200, "a loop is shorter by its trims and its fade");
  ok(Math.abs(l[l.length - 1] - l[0]) < 0.06, "…and its end meets its start");
  ok(Math.abs(l[400] - x[410]) < 1e-6, "…while the middle is untouched");
}
