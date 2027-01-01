// Uploaded music, whole (lib/localLibrary.ts, lib/localMusicDb.ts), beside Orbit's own sounds. Run by
// scripts/checks/players.ts.
import {
  disk,
  heard,
  kept,
  last,
  leavePage,
  live,
  players,
  saved,
  settle,
  song,
  wait,
} from "@/scripts/checks/players/browser";
import { join } from "node:path";
import * as A from "@/lib/ambient";
import { hush } from "@/lib/hush";
import * as L from "@/lib/localLibrary";
import { ok, results } from "@/scripts/checks/helpers";
import { reads } from "@/scripts/checks/players/reads";

const state = () => reads(L.useLocalLibrary);
const at = () => reads(L.useLocalProgress).currentTime;
const now = () => state().tracks.find((t) => t.id === state().activeTrackId)?.name;
const player = () => players[players.length - 1];
/** The name of what can be heard, or "" */
const hears = () => (player() && !player().paused ? (now() ?? "?") : "");
const idOf = (name: string) => state().tracks.find((t) => t.name === name)!.id;
const refused = async (f: () => Promise<unknown>) => {
  try {
    await f();
    return false;
  } catch {
    return true;
  }
};

console.log("uploaded music: files");
await L.hydrateLocalLibrary();
ok(state().loaded && !state().tracks.length, "an empty library loads");
ok((await L.musicManifest()) === null, "…and adds nothing to a backup");
let up = await L.uploadLocalTracks([
  song("one", 100),
  song("two", 80),
  song("three", 60),
  new File(["x"], "notes.txt"),
]);
ok(up.added === 3 && !up.failed && !up.skipped && !up.full, "songs are added, other files left out");
ok(saved("tracks").length === 3 && saved("tracks").every((t) => t.blob && t.hash), "…and saved in the browser");
up = await L.uploadLocalTracks([song("one", 100), song("four", 50)]);
ok(up.added === 1 && up.skipped === 1 && up.matchedIds[0] === idOf("one"), "a song that is there already is skipped");
up = await L.uploadLocalTracks([song("five", 10), song("five", 10)]);
ok(up.added === 1 && up.skipped === 1, "…also twice in one upload");
await L.removeLocalTrack(idOf("five"));

disk.full = true;
up = await L.uploadLocalTracks([song("one", 100), song("big", 500), song("bigger", 600)]);
ok(
  up.full && up.added === 0 && up.failed === 2 && up.skipped === 1,
  "a full disk is said, with how many were not saved",
);
ok(state().tracks.length === 4 && saved("tracks").length === 4, "…and no song shows that isn't saved");
disk.full = false;
disk.refuse = true;
up = await L.uploadLocalTracks([song("odd", 5)]);
ok(up.failed === 1 && !up.full && state().tracks.length === 4, "another failure is counted as well");
ok(await refused(() => L.removeLocalTrack(idOf("one"))), "a delete that fails says so");
ok(!!state().tracks.find((t) => t.name === "one"), "…and the song stays");
ok(await refused(L.clearAllLocalTracks), "…so does clearing the library");
ok(state().tracks.length === 4, "…and all songs stay");
disk.refuse = false;
ok(L.formatTrackName("my_song_v2.mp3") === "my song v2" && L.formatTrackName(".mp3") === ".mp3", "names are tidied");

console.log("one after another");
L.playLocalTrack(idOf("one"));
await wait(2);
ok(hears() === "one" && state().playing && Math.abs(at() - 2) < 0.6, "a song plays");
ok(state().tracks[0].duration === 100 && saved("tracks")[0].duration === 100, "its length is learned and saved");
await wait(100);
ok(hears() === "two", "at its end the next one starts by itself");
await wait(80 + 60 + 50);
ok(hears() === "" && !state().playing, "at the end of the list the music stops");
L.cycleLocalLoop();
L.playLocalTrack(idOf("four"));
await wait(52);
ok(state().loop === "all" && hears() === "one", "loop all: the list starts again");
L.cycleLocalLoop();
await wait(320);
ok(state().loop === "one" && hears() === "one", "loop one: the same song again");
L.cycleLocalLoop();

console.log("queue, next and back");
L.playLocalTrack(idOf("one"), null, true);
ok(!L.addToLocalQueue(idOf("one")) && !L.addToLocalQueue("nope"), "not the playing song, and nothing unknown");
ok(L.addToLocalQueue(idOf("four")), "a song is queued");
await wait(102);
ok(hears() === "four" && !state().queue.length, "it comes next, before the list");
L.nextLocalLibraryTrack();
await wait(1);
ok(hears() === "one", "next at the end of the list goes to its start");
L.prevLocalLibraryTrack();
await wait(1);
ok(hears() === "four", "back at the start goes to the end");
await wait(5);
L.prevLocalLibraryTrack();
ok(at() === 0 && now() === "four", "back in the middle of a song starts it again");
for (const n of ["one", "two", "three"]) L.addToLocalQueue(idOf(n));
L.reorderLocalQueue(2, 0);
L.removeFromLocalQueue(1);
ok(state().queue.join() === [idOf("three"), idOf("two")].join(), "the queue can be changed");
await L.removeLocalTrack(idOf("three"));
ok(
  state().queue.join() === idOf("two") && saved("tracks").length === 3,
  "a deleted song leaves the queue and the disk",
);
L.clearLocalQueue();
L.toggleLocalShuffle();
let same = 0;
for (let i = 0; i < 20; i++) {
  const before = now();
  L.nextLocalLibraryTrack();
  await wait(1);
  if (hears() === before) same++;
}
ok(same === 0, "shuffle never repeats the song it leaves");
L.toggleLocalShuffle();

console.log("seek");
L.playLocalTrack(idOf("one"), null, true);
await wait(1);
L.seekLocalLibrary(95);
await wait(1);
ok(Math.abs(at() - 96) < 0.6, "it plays from where you click");
await wait(6);
ok(hears() === "two", "…and near the end the next one follows");
L.toggleLocalLibraryPlay();
L.seekLocalLibrary(30);
ok(hears() === "" && at() === 30, "clicked while paused: the spot moves");
L.toggleLocalLibraryPlay();
await wait(1);
ok(hears() === "two" && Math.abs(at() - 31) < 0.6, "…and play starts there");
L.seekLocalLibrary(1e6);
ok(at() === 80, "never past the end");
L.seekLocalLibrary(-5);
ok(at() === 0, "…nor before the start");

console.log("quiet in videos and mock tests");
await wait(10);
let end = hush();
const spot = at();
ok(hears() === "" && state().playing, "a video: the music pauses");
await wait(200);
ok(hears() === "" && at() === spot, "…stays silent and keeps its spot, however long it takes");
end();
await wait(1);
ok(hears() === "two" && Math.abs(at() - spot - 1) < 0.6, "…and carries on by itself afterwards");
L.toggleLocalLibraryPlay();
end = hush();
end();
await wait(1);
ok(hears() === "", "paused before the video: it stays paused after it");
end = hush();
L.toggleLocalLibraryPlay();
await wait(1);
ok(hears() === "", "play pressed in a mock test: still silent");
void player().play();
await wait(1);
ok(hears() === "", "…also with the keyboard's media key");
L.nextLocalLibraryTrack();
await wait(1);
ok(hears() === "", "…also with next");
end();
await wait(1);
ok(hears() !== "", "…and it plays once the test is over");
end = hush();
L.toggleLocalLibraryPlay();
end();
await wait(1);
ok(hears() === "" && !state().playing, "paused during a video: it doesn't come back");

console.log("with Orbit's own sounds");
L.playLocalTrack(idOf("one"));
await wait(1);
A.playAmbient(["ocean"]);
await wait(2);
ok(heard() === "ocean" && hears() === "", "Orbit's sounds stop the uploaded music");
L.toggleLocalLibraryPlay();
await wait(3);
ok(heard() === "" && hears() === "one", "…and the other way round");
end = hush();
A.playAmbient(["ocean"]);
end();
await wait(2);
ok(heard() === "ocean" && hears() === "", "…also when it changes during a video");
A.closeAmbient();

console.log("playlists");
const mix = (await L.createLocalPlaylist(" Mix "))!;
ok(mix.name === "Mix" && (await L.createLocalPlaylist("  ")) === null, "a playlist needs a name");
await L.addTrackToLocalPlaylist(mix.id, idOf("four"));
await L.addTrackToLocalPlaylist(mix.id, idOf("two"));
await L.addTrackToLocalPlaylist(mix.id, idOf("two"));
ok(saved("playlists")[0].trackIds.length === 2, "songs are added once, and saved");
L.playLocalPlaylist(mix.id);
await wait(52);
ok(hears() === "two", "it plays in its own order");
await wait(81);
ok(!state().playing, "…and stops at its end");
const manifest = await L.musicManifest();
ok(
  manifest?.playlists[0].tracks.map((t) => t.name).join() === "four,two" && manifest.unplaylisted[0].name === "one",
  "a backup gets the names of the songs and playlists",
);
ok(!JSON.stringify(manifest).includes("blob"), "…without the audio");
const text = L.exportLocalPlaylistsJson();
const back = await L.importLocalPlaylistsJson(text);
ok(back.imported === 1 && back.matched === 2 && !back.missing, "exported playlists import again");
ok(!!(await L.importLocalPlaylistsJson("{")).error, "…and rubbish is refused");
await L.removeTrackFromLocalPlaylist(mix.id, idOf("four"));
ok(
  state().playlists[0].trackIds.length === 1 && !!idOf("four"),
  "taken out of a playlist, a song stays in the library",
);
await L.deleteLocalPlaylist(mix.id);
ok(state().playlists.length === 1 && state().tracks.length === 3, "a deleted playlist leaves its songs");

console.log("after a reload");
L.playLocalTrack(idOf("two"), null, true);
await wait(33);
leavePage();
ok(last().source === "local" && Math.abs(last().positionSec - 33) < 0.6, "leaving the page saves the spot");
L.toggleLocalLibraryPlay();
// the same browser with the module loaded afresh, as a reload does
const again = (await import(`${join(import.meta.dir, "..", "..", "..", "lib", "localLibrary.ts")}?reload`)) as typeof L;
ok(!reads(again.useLocalLibrary).loaded, "(a fresh page)");
await again.hydrateLocalLibrary();
await settle();
const fresh = () => reads(again.useLocalLibrary);
ok(fresh().tracks.length === 3 && fresh().playlists.length === 1, "songs and playlists are still there");
ok(!fresh().playing && fresh().activeTrackId === idOf("two"), "the last song waits, silent");
ok(await again.toggleLastLocalTrack(), "the play button takes it");
await wait(1);
const p = players[players.length - 1];
ok(players.length === 2 && !p.paused && Math.abs(p.currentTime - 34) < 1, "…from where it was");
await again.toggleLastLocalTrack();
ok(p.paused, "…and pauses it");
await again.toggleLastLocalTrack();
await wait(2);
again.closeLocalLibrary();
await settle();
leavePage();
ok(p.paused && !fresh().activeTrackId && last().closed === true, "closing the player empties it, and is remembered");
const third = (await import(`${join(import.meta.dir, "..", "..", "..", "lib", "localLibrary.ts")}?closed`)) as typeof L;
await third.hydrateLocalLibrary();
await settle();
ok(!reads(third.useLocalLibrary).activeTrackId, "…so after a reload it stays away");
ok(await third.toggleLastLocalTrack(), "…until the play button");
await wait(1);
const p3 = players[players.length - 1];
ok(p3 !== p && !p3.paused && Math.abs(p3.currentTime - 37) < 1.5, "…which carries on from where it was closed");
ok(!last().closed, "…and opens the player again");
await third.toggleLastLocalTrack();
kept.clear();
ok(!(await again.toggleLastLocalTrack()), "nothing heard before: left to Orbit's own sounds");

console.log("delete");
L.playLocalTrack(idOf("one"), null, true);
await wait(1);
const urls = live.urls();
await L.removeLocalTrack(idOf("one"));
await settle();
ok(players[0].paused && !state().activeTrackId && !state().playing, "deleting the song that plays stops it");
ok(state().tracks.length === 2 && live.urls() === urls - 1, "…and frees its memory");
await L.clearAllLocalTracks();
ok(!state().tracks.length && !saved("tracks").length, "clearing the library removes every song");
ok(state().playlists.length === 1 && !state().playlists[0].trackIds.length, "…and keeps the playlists, empty");
L.toggleLocalLibraryPlay();
L.nextLocalLibraryTrack();
ok(!state().playing, "play and next in an empty library do nothing");

process.exit(results.failed ? 1 : 0);
