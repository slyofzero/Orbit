// check.ts section: the small parts around the music: quiet for videos and mocks (lib/hush.ts), what was heard last
// (lib/lastAudio.ts), the values screens follow (lib/liveStore.ts) and which tab is in view (lib/inView.ts).
import { hush, isHushed, onHushChange } from "@/lib/hush";
import { anotherTabInView, holdInView } from "@/lib/inView";
import { closeLastAudio, readLastAudio, saveLastAudio } from "@/lib/lastAudio";
import { liveStore } from "@/lib/liveStore";
import { ok } from "@/scripts/checks/helpers";

/** Runs `f` with a global replaced, and puts the old one back. */
async function withGlobal(name: string, value: unknown, f: () => unknown) {
  const old = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  try {
    await f();
  } finally {
    if (old) Object.defineProperty(globalThis, name, old);
    else delete (globalThis as Record<string, unknown>)[name];
  }
}

console.log("quiet");
{
  const said: boolean[] = [];
  onHushChange((h) => said.push(h));
  const video = hush();
  const mock = hush();
  ok(isHushed() && said.join() === "true", "two that want quiet: it gets quiet once");
  video();
  ok(isHushed() && said.length === 1, "one ends: still quiet");
  video();
  ok(isHushed(), "ending the same one twice changes nothing");
  mock();
  ok(!isHushed() && said.join() === "true,false", "both ended: the sound comes back, once");
}

console.log("last heard");
{
  const kept = new Map<string, string>();
  const storage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  const KEY = "orbit.audio.last";
  await withGlobal("localStorage", storage, () => {
    ok(readLastAudio() === null, "nothing heard yet");
    saveLastAudio({ source: "ambient", soundId: "lofi-love", positionSec: 61.27 });
    ok(JSON.stringify(readLastAudio()) === '{"source":"ambient","soundId":"lofi-love","positionSec":61.2}', "a song");
    saveLastAudio({ source: "ambient", soundId: "ocean" });
    ok(JSON.stringify(readLastAudio()) === '{"source":"ambient","soundId":"ocean"}', "a sound without a position");
    saveLastAudio({ source: "local", trackId: "t1", playlistId: null, positionSec: Number.NaN });
    const last = readLastAudio();
    ok(last?.source === "local" && last.positionSec === 0, "a position that is no number is the start");
    for (const bad of ["{", "null", "5", '{"source":"local"}', '{"source":"tv"}', '"x"']) {
      kept.set(KEY, bad);
      ok(readLastAudio() === null, `rubbish is nothing: ${bad}`);
    }
    kept.set(KEY, '{"source":"local","trackId":"t1","playlistId":7,"positionSec":-3}');
    const fixed = readLastAudio();
    ok(fixed?.source === "local" && fixed.playlistId === null && fixed.positionSec === 0, "odd fields are put right");
    saveLastAudio({ source: "ambient", soundId: "ocean", positionSec: 5 });
    closeLastAudio();
    const shut = readLastAudio();
    ok(shut?.closed === true && shut.source === "ambient" && shut.positionSec === 5, "closed: it is kept, and marked");
    saveLastAudio({ source: "ambient", soundId: "ocean", positionSec: 6 });
    ok(!readLastAudio()?.closed, "…until something plays again");
    kept.clear();
    closeLastAudio();
    ok(!kept.size, "nothing heard: nothing to close");
  });
  const full = {
    getItem: () => null,
    setItem: () => {
      throw new Error("full");
    },
  };
  await withGlobal("localStorage", full, () => {
    saveLastAudio({ source: "ambient", soundId: "ocean" });
    ok(true, "a full storage breaks nothing");
  });
}

console.log("live store");
{
  const s = liveStore({ a: 1, b: "x" });
  const before = s.get();
  s.put({ a: 1 });
  ok(s.get() === before, "the same value: no change, so nothing redraws");
  s.put({ a: 2 });
  ok(s.get() !== before && s.get().a === 2 && s.get().b === "x", "a change keeps the other fields");
}

console.log("tab in view");
{
  // the shared locks of one browser, as every tab sees them
  const held = new Set<{ name: string }>();
  const locks = {
    request: async (name: string, _: object, f: () => Promise<void>) => {
      const mine = { name };
      held.add(mine);
      await f();
      held.delete(mine);
    },
    query: async () => ({ held: [...held] }),
  };
  await withGlobal("navigator", { locks }, async () => {
    ok(!(await anotherTabInView()), "no tab in view");
    held.add({ name: "orbit.routine.reminded" });
    ok(!(await anotherTabInView()), "another lock of Orbit doesn't count");
    const [one, two] = [holdInView(), holdInView()];
    ok(await anotherTabInView(), "a tab in view is seen");
    one();
    await Bun.sleep(1);
    ok(await anotherTabInView(), "…while there still is one");
    two();
    await Bun.sleep(1);
    ok(!(await anotherTabInView()), "…and not after the last one is hidden");
  });
  await withGlobal("navigator", {}, async () => {
    holdInView()();
    ok(!(await anotherTabInView()), "a browser without locks: the guard works as for one tab");
  });
  const broken = { query: () => Promise.reject(new Error("no")) };
  await withGlobal("navigator", { locks: broken }, async () =>
    ok(!(await anotherTabInView()), "…and so does one that refuses"),
  );
}
