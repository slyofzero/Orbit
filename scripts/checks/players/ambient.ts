// Orbit's own sounds, whole (lib/ambient.ts). Run by scripts/checks/players.ts.
import {
  engine,
  heard,
  kept,
  last,
  leavePage,
  master,
  settle,
  sounding,
  tabs,
  wait,
} from "@/scripts/checks/players/browser";
import * as A from "@/lib/ambient";
import { hush } from "@/lib/hush";
import { SOUNDS, soundById, stepSound, volumeGain } from "@/lib/sounds";
import { ok, results } from "@/scripts/checks/helpers";
import { reads } from "@/scripts/checks/players/reads";

const state = () => reads(A.useAmbient);
const progress = () => reads(A.useAmbientProgress);
const [a, b, c] = SOUNDS.filter((s) => s.song).map((s) => s.id);
const long = (id: string) => soundById(id)!.song!;
const play = async (...mix: string[]) => {
  A.playAmbient(mix);
  await wait(2);
};
/** Everything off, as on a first visit. */
const reset = async () => {
  A.closeAmbient();
  A.clearAmbientQueue();
  if (state().loop === "one") A.cycleAmbientLoop();
  if (state().shuffle) A.toggleAmbientShuffle();
  kept.clear();
  await wait(5);
};

console.log("player: Orbit's sounds");
ok(!state().playing && !sounding.length, "a visit starts silent");
ok(soundById(A.mixToResume()[0])?.song, "someone new gets a song");
await play(a);
ok(heard() === a && state().playing && state().mix.join() === a, "a song plays");
ok(!state().loading.length, "…and is no longer loading");
ok(sounding[0].loop === false, "…once, not in a loop");

console.log("one after another");
await wait(long(a));
ok(heard() === b, "at its end the next song starts by itself");
await wait(long(b) - 5);
ok(heard() === b, "…which plays whole");
await wait(10);
ok(heard() === c, "…and then the one after it");
await reset();
const songs = SOUNDS.filter((s) => s.song).map((s) => s.id);
await play(songs[songs.length - 1]);
await wait(long(songs[songs.length - 1]));
ok(heard() === songs[0], "after the last song the first one comes");
await reset();
await play(a, "light-rain");
await wait(long(a));
ok(heard() === ["light-rain", b].sort().join(), "the rain beside a song plays on under the next one");
await reset();
await play("ocean");
await wait(3600);
ok(heard() === "ocean" && sounding[0].loop, "a sound that isn't a song keeps going");

console.log("queue");
await reset();
await play(a);
ok(A.addToAmbientQueue(c) && !A.addToAmbientQueue(c), "a song is queued, but not twice in a row");
ok(!A.addToAmbientQueue("nope"), "…and nothing unknown");
await wait(long(a));
ok(heard() === c && !state().queue.length, "the queued song comes next");
await wait(long(c));
ok(heard() === stepSound("lofi", c, 1), "…and the music moves on after it");
await reset();
await play(a);
ok(!A.addToAmbientQueue(a), "what plays now isn't queued right behind itself");
A.addToAmbientQueue(b);
A.addToAmbientQueue(c);
A.addToAmbientQueue("ocean");
A.reorderAmbientQueue(2, 0);
ok(state().queue.join() === ["ocean", b, c].join(), "the queue can be put in another order");
A.removeFromAmbientQueue(1);
ok(state().queue.join() === ["ocean", c].join(), "…and one taken out");
A.nextAmbient();
await wait(2);
ok(heard() === "ocean" && state().queue.join() === c, "next takes the first of the queue");
await wait(A.AUDIO_QUEUE_SECONDS - 10);
ok(heard() === "ocean", "a sound without an end gets its 3 minutes");
await wait(20);
ok(heard() === c && !state().queue.length, "…then makes room for the queue");
await reset();
await play("ocean");
await wait(1000);
A.addToAmbientQueue(a);
A.clearAmbientQueue();
await wait(1000);
ok(heard() === "ocean", "an emptied queue changes nothing");
A.addToAmbientQueue(a);
const video = hush();
await wait(A.AUDIO_QUEUE_SECONDS + 60);
ok(state().mix.join() === "ocean", "the queue waits while a video plays");
video();
await wait(30);
ok(heard() === a, "…and goes on afterwards");

console.log("loop and shuffle");
await reset();
await play(a);
A.cycleAmbientLoop();
await wait(long(a) * 3);
ok(heard() === a, "loop repeats the song");
A.addToAmbientQueue(b);
await wait(long(a));
ok(heard() === b && state().loop === "one", "…but the queue still comes first");
await reset();
A.toggleAmbientShuffle();
await play(a);
const order: string[] = [a];
for (let i = 0; i < 12; i++) {
  A.nextAmbient();
  await wait(2);
  order.push(heard());
}
ok(
  order.every((id, i) => soundById(id)?.song && !order.slice(Math.max(0, i - 5), i).includes(id)),
  "shuffle: always songs, none back soon",
);

console.log("next and back");
await reset();
await play(b);
A.nextAmbient();
await wait(2);
A.prevAmbient();
await wait(2);
ok(heard() === b, "back is what played before");
A.prevAmbient();
await wait(2);
ok(heard() === a, "…and before that the one above it in the list");
A.stopAmbient();
A.nextAmbient();
await wait(2);
ok(heard() === b, "next works while it is stopped");

console.log("seek");
await reset();
await play(a);
A.seekAmbient(60);
await wait(1);
ok(Math.abs(progress().currentTime - 61) < 0.6 && heard() === a, "it plays from where you click");
A.seekAmbient(long(a) - 5);
await wait(8);
ok(heard() === b, "near the end: the song ends and the next one starts");
A.seekAmbient(1e9);
ok(progress().currentTime <= long(b), "never past the end");
await reset();
await play(a);
await wait(20);
A.stopAmbient();
A.seekAmbient(90);
await wait(1);
ok(heard() === a && Math.abs(progress().currentTime - 91) < 0.6, "clicked while paused: it plays from there");
await reset();
await play("ocean");
A.seekAmbient(30);
ok(heard() === "ocean" && progress().duration === 0, "a sound without an end has nothing to seek");

console.log("stop and carry on");
await reset();
await play(a, "ocean");
await wait(40);
A.stopAmbient();
await wait(5);
ok(!sounding.length && !state().playing && !engine.awake, "stop: silent, and the audio engine sleeps");
ok(last().soundId === a && Math.abs(last().positionSec - 42) < 1, "where it was is saved");
A.resumeAmbient();
await wait(1);
ok(heard() === [a, "ocean"].sort().join() && Math.abs(progress().currentTime - 43) < 1, "play carries on from there");
await wait(30);
leavePage();
ok(Math.abs(last().positionSec - 73) < 1.5, "leaving the page saves the spot too");
A.closeAmbient();
await wait(5);
leavePage();
ok(!sounding.length && last().closed === true && last().soundId === a, "closing the player is remembered");
A.resumeAmbient();
await wait(1);
ok(heard().includes(a) && Math.abs(progress().currentTime - 74) < 1.5, "…and the play button still carries on there");
ok(!last().closed, "…which opens the player again");
A.stopAmbient();
A.closeAmbient();
ok(last().closed === true, "a paused one can be closed too");
await reset();
A.playAmbient([]);
ok(!state().playing, "an empty mix is silence");

console.log("quiet in a mock test");
await reset();
A.setAmbientVolume(50);
await play(a);
ok(Math.abs(master() - volumeGain(50)) < 1e-9, "it is heard at the chosen volume");
const mock = hush();
await wait(5);
ok(master() === 0 && !engine.awake && state().playing, "a mock test: silent, but not forgotten");
A.setAmbientVolume(80);
ok(master() === 0, "…also when the volume changes");
mock();
await wait(1);
ok(master() > 0 && engine.awake, "…and back afterwards");

console.log("volume of one sound, other tabs, a missing file");
A.setAmbientLevel(a, 0.3);
ok(state().levels[a] === 0.3 && kept.get("orbit-ambient-levels")?.includes("0.3"), "a level of its own is saved");
await reset();
const sent = tabs.sent;
await play(a);
ok(tabs.sent === sent + 1, "starting tells the other tabs");
tabs.hear();
ok(!state().playing, "…and another tab that starts stops this one");
await reset();
engine.broken.add(b);
await play(b);
ok(!state().playing && !state().loading.length, "a song that can't be loaded stops, without hanging");
await play(b, "ocean");
ok(heard() === "ocean" && state().mix.join() === "ocean", "…and the sound beside it plays on");
engine.broken.clear();
await reset();
A.playAmbient([a]);
A.playAmbient([b]);
A.playAmbient([c]);
await settle();
await wait(3);
ok(heard() === c, "three quick clicks: only the last one plays");
await reset();
A.playAmbient([a]);
A.stopAmbient();
await wait(3);
ok(!sounding.length, "stopped while it loads: it stays silent");

process.exit(results.failed ? 1 : 0);
