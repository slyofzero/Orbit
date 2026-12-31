import { strFromU8, unzipSync } from "fflate";
import { zipBackup } from "@/lib/export/zip";
import { ok } from "@/scripts/checks/helpers";
import {
  buildMusicManifest,
  countManifestTracks,
  findMissingMusic,
  isMusicManifest,
  withMusic,
} from "@/lib/musicBackup";

console.log("\nmusicBackup");

ok(buildMusicManifest([], []) === null, "empty library produces null manifest");

const tracks = [
  { id: "t1", name: "Song A", duration: 180, size: 1000, hash: "aaa" },
  { id: "t2", name: "Song B", duration: 200, size: 2000, hash: "bbb" },
  { id: "t3", name: "Song C", duration: 120, size: 1500 },
];
const playlists = [{ name: "Focus", trackIds: ["t1", "t2"] }];

const manifest = buildMusicManifest(tracks, playlists);
ok(
  manifest !== null && manifest.playlists.length === 1 && manifest.unplaylisted.length === 1,
  "builds manifest with playlists and unplaylisted",
);
ok(isMusicManifest(manifest) && !isMusicManifest({ version: 2 }) && !isMusicManifest(null), "validates manifest shape");
ok(manifest !== null && countManifestTracks(manifest) === 3, "counts unique tracks in manifest");

const missingAll = manifest ? findMissingMusic(manifest, []) : null;
ok(
  missingAll !== null && missingAll.totalMissing === 3 && missingAll.missingPlaylists.length === 1,
  "reports all tracks missing when browser is empty",
);

const missingSome = manifest ? findMissingMusic(manifest, [{ name: "Renamed A", size: 999, hash: "aaa" }]) : null;
ok(
  missingSome !== null && missingSome.totalMissing === 2 && missingSome.missingPlaylists[0]?.tracks.length === 1,
  "matches existing track by SHA-256 hash even if renamed",
);

const missingByName = manifest
  ? findMissingMusic(manifest, [
      { name: "Song A", size: 1000, hash: "aaa" },
      { name: "Song B", size: 2000, hash: "bbb" },
      { name: "song c", size: 1500 },
    ])
  : null;
ok(missingByName === null, "returns null when all tracks are already present");

// the manifest goes into the text of progress.json as it is
const progressText = JSON.stringify({
  format: "orbit-backup",
  tables: { questions: [{ stem: 'a "}" and a { in $x^{2}$ }' }] },
});
const both = JSON.parse(withMusic(progressText, manifest)) as Record<string, unknown>;
ok(
  JSON.stringify(both) === JSON.stringify({ ...JSON.parse(progressText), music_playlists: manifest }),
  "withMusic gives the same file as reading and writing it all",
);
ok(isMusicManifest(both.music_playlists), "…which an import reads back");
ok(
  withMusic(progressText, null) === progressText && withMusic(progressText, undefined) === progressText,
  "no music: untouched",
);
ok(JSON.parse(withMusic("{}", manifest)).music_playlists.version === 1, "an empty object works");
ok(JSON.parse(withMusic(`${JSON.stringify({ a: 1 }, null, 2)}\n`, manifest)).a === 1, "…and a pretty-printed one");
ok(withMusic("", manifest) === "", "…and no text stays none");
const files = unzipSync(
  zipBackup({
    progress: progressText,
    music: manifest,
    questions: null,
    plan: null,
    mistakes: null,
    stats: null,
    routines: null,
    routinesInProgress: false,
    context: null,
  }),
);
ok(
  isMusicManifest(JSON.parse(strFromU8(files["progress.json"])).music_playlists),
  "the zip holds the names of the songs",
);
