// check.ts section: ambient sounds (lib/sounds.ts): the library, the settings and the loop. Run: bun run check
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { SETTING_DEFAULTS, checkSetting } from "@/lib/settings";
import {
  MIX_MAX,
  SOUNDS,
  SOUND_GROUPS,
  clampLevel,
  inAutoplay,
  loopChannel,
  measureBufferLoudness,
  mixName,
  moveQueueItem,
  nextSound,
  normalizeGain,
  pickSongWithLayers,
  readAutoplay,
  readLevels,
  readMix,
  setLayerInMix,
  soundById,
  tapSound,
  turnSeconds,
  volumeGain,
} from "@/lib/sounds";
import { ok } from "@/scripts/checks/helpers";

console.log("ambient sounds");
{
  const dir = join(import.meta.dir, "..", "..", "public", "sounds");
  const ids = SOUNDS.map((s) => s.id);
  ok(new Set(ids).size === ids.length, "every sound has its own id");
  const size = (id: string) => (existsSync(join(dir, `${id}.mp3`)) ? statSync(join(dir, `${id}.mp3`)).size : Infinity);
  ok(
    SOUNDS.every((s) => size(s.id) < (s.song ? 2_500_000 : 1_000_000)),
    "…and a file under 1 MB, a song under 2.5 MB",
  );
  ok(
    SOUNDS.every((s) => !s.song || Math.abs(size(s.id) / 10_000 - s.song) < 2),
    "a song is as long as it says (80 kbit/s)",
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
      (s) =>
        (s.group === "recorded" || s.group === "lofi" ? !!s.source : true) &&
        (!s.source || s.source.url.startsWith("https://")),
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
  ok(
    readAutoplay("off") === null && readAutoplay("all") === "all" && readAutoplay("lofi") === "lofi",
    "autoplay is read",
  );
  ok(!!checkSetting("sound_autoplay", "nope").error, "…and only from the library or one of its groups");
  const rolls = [0, 0.3, 0.6, 0.999];
  ok(
    SOUND_GROUPS.every((g) => rolls.every((n) => soundById(nextSound(g.id, [], n))?.group === g.id)),
    "autoplay stays in its group",
  );
  for (const from of ["all", "noise", "lofi"] as const) {
    const pool = SOUNDS.filter((s) => inAutoplay(from, s.id));
    const run: string[] = [];
    let soon = false;
    for (let i = 0; i < 400; i++) {
      const id = nextSound(from, run, (i * 0.618034) % 1);
      soon ||= run.slice(-Math.floor(pool.length / 2)).includes(id);
      run.push(id);
    }
    ok(!soon && new Set(run).size === pool.length, `${from}: every sound gets its turn and none comes back soon`);
  }
  ok(
    SOUNDS.every((s) => (s.group === "lofi") === (s.song !== undefined) && turnSeconds(s.id) >= 90),
    "lofi is whole songs; every turn of autoplay lasts minutes",
  );
  ok(volumeGain(0) === 0 && volumeGain(50) < volumeGain(100) / 2, "the volume runs from silent, finer at the low end");

  // loudness normalization shared between Orbit sounds and local uploaded tracks
  const quiet = Float32Array.from({ length: 4096 }, (_, i) => 0.05 * Math.sin(i / 10));
  const loud = Float32Array.from({ length: 4096 }, (_, i) => 0.5 * Math.sin(i / 10));
  const qStats = measureBufferLoudness([quiet]);
  const lStats = measureBufferLoudness([loud]);
  ok(
    qStats.rmsDb < lStats.rmsDb && Math.abs(lStats.rmsDb - qStats.rmsDb - 20) < 0.2,
    "measureBufferLoudness tracks a 20 dB amplitude difference",
  );
  ok(
    normalizeGain(qStats.rmsDb, -20, qStats.peak) > 1 && normalizeGain(lStats.rmsDb, -20, lStats.peak) < 1,
    "normalizeGain boosts quiet tracks and attenuates loud tracks",
  );
  ok(normalizeGain(-25, -20, 0.9, 0.98) <= 0.98 / 0.9 + 1e-6, "normalizeGain caps gain so peaks do not clip");
  ok(normalizeGain(-Infinity) === 1 && normalizeGain(-80) === 1, "normalizeGain leaves silence neutral");

  // a slow sine, cut anywhere: the end of the loop runs on into its start
  const x = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 37));
  const l = loopChannel(x, 200, 10);
  ok(l.length === 1000 - 20 - 200, "a loop is shorter by its trims and its fade");
  ok(Math.abs(l[l.length - 1] - l[0]) < 0.06, "…and its end meets its start");
  ok(Math.abs(l[400] - x[410]) < 1e-6, "…while the middle is untouched");

  // per-sound levels and layer mixing for the Sounds panel
  ok(clampLevel(-0.2) === 0 && clampLevel(1.5) === 1 && clampLevel(Number.NaN) === 1, "levels clamp to 0..1");
  const parsed = readLevels(JSON.stringify({ "light-rain": 0.4, unknown: 0.5, crickets: 2 }));
  ok(parsed["light-rain"] === 0.4 && parsed.crickets === 1 && !("unknown" in parsed), "readLevels filters valid ids");
  ok(
    setLayerInMix(["lofi-fire-place"], true, "light-rain", 0.5).mix.join() === "lofi-fire-place,light-rain",
    "turning a layer up adds it beside a song",
  );
  ok(
    setLayerInMix(["lofi-fire-place", "light-rain"], true, "light-rain", 0).mix.join() === "lofi-fire-place",
    "turning a layer to 0 removes only that layer",
  );
  const layers = ["light-rain", "crickets", "campfire", "dawn-birds"];
  ok(
    pickSongWithLayers(["light-rain", "lofi-fire-place"], true, "lofi-love", layers).mix.join() ===
      "lofi-love,light-rain",
    "switching songs keeps active nature layers playing",
  );
  ok(
    pickSongWithLayers(["lofi-fire-place", "light-rain"], true, "lofi-fire-place", layers).mix.join() === "light-rain",
    "pausing the song keeps active nature layers playing",
  );
  ok(SETTING_DEFAULTS.sound_autoplay === "lofi", "sound_autoplay defaults to lofi (autoplay songs on)");
  ok(
    moveQueueItem(["a", "b", "c", "d"], 0, 2).join() === "b,c,a,d" &&
      moveQueueItem(["a", "b", "c"], 2, 0).join() === "c,a,b" &&
      moveQueueItem(["a", "b"], 1, 1).join() === "a,b" &&
      moveQueueItem(["a", "b"], -1, 1).join() === "a,b" &&
      moveQueueItem(["a", "b"], 0, 5).join() === "a,b",
    "moveQueueItem reorders items and ignores out-of-range moves",
  );
}
