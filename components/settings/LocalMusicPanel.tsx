"use client";
// Persistent local music library + custom playlists, styled cleanly to match the Songs and Audio tabs.
// The upload dropzone and playlist management tools stay tucked behind compact toolbar buttons unless opened
// (or when the library is empty), keeping the track list front and center.

import { useEffect, useRef, useState } from "react";
import { IconBox, IconMusic, IconPlay, IconPlus, IconTrash, IconUpload } from "@/components/icons";
import {
  Button,
  FileInput,
  IconButton,
  SoundTile,
  Tabs,
  Text,
  TextField,
  YesNoDialog,
  useToast,
} from "@/components/ui";
import type { SoundTileTone } from "@/components/ui/SoundTile";
import { QueueButton } from "@/components/settings/QueueButton";
import { QueueList } from "@/components/settings/QueueList";
import { txt } from "@/components/utils/txt";
import {
  addToLocalQueue,
  addTrackToLocalPlaylist,
  clearAllLocalTracks,
  clearLocalQueue,
  createLocalPlaylist,
  deleteLocalPlaylist,
  exportLocalPlaylistsJson,
  hydrateLocalLibrary,
  importLocalPlaylistsJson,
  nextLocalLibraryTrack,
  playLocalPlaylist,
  playLocalTrack,
  queueLocalPlaylist,
  removeFromLocalQueue,
  removeLocalTrack,
  removeTrackFromLocalPlaylist,
  reorderLocalQueue,
  toggleLocalLibraryPlay,
  uploadLocalTracks,
  useLocalLibrary,
  type UploadTracksResult,
} from "@/lib/localLibrary";
import { songTime } from "@/lib/sounds";

const TONES: readonly SoundTileTone[] = ["brick", "pond", "leaf", "plum", "indigo", "wood"];

/** What a delete button asks about first. */
type Asking =
  | { what: "track"; id: string; name: string }
  | { what: "from-playlist"; id: string; name: string; playlist: string; playlistName: string }
  | { what: "playlist"; id: string; name: string }
  | { what: "library"; count: number };

const some = (n: number, one: string, many = `${one}s`) => `**${n}** ${n === 1 ? one : many}`;

/** What went wrong with an upload, or null. */
function uploadProblem({ failed, full }: UploadTracksResult): string | null {
  if (full) return `Your browser has no room left: ${some(failed, "song")} not saved. Delete some songs and try again.`;
  return failed > 0 ? `${some(failed, "song")} couldn't be saved. Try again.` : null;
}

export function LocalMusicPanel() {
  const lib = useLocalLibrary();
  const toast = useToast();
  const [emptyFiles] = useState<File[]>([]);
  const [newPlName, setNewPlName] = useState("");
  const [viewingId, setViewingId] = useState<string | "all">("all");
  const [showUpload, setShowUpload] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [showAddTrack, setShowAddTrack] = useState(false);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [importingFolder, setImportingFolder] = useState(false);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const playlistImportRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void hydrateLocalLibrary();
  }, []);

  const viewingPlaylist = viewingId === "all" ? null : (lib.playlists.find((p) => p.id === viewingId) ?? null);
  const activeTrack = lib.tracks.find((t) => t.id === lib.activeTrackId) ?? null;
  const uploadOpen = showUpload || (lib.loaded && lib.tracks.length === 0);

  const visibleTracks = viewingPlaylist
    ? viewingPlaylist.trackIds
        .map((id) => lib.tracks.find((t) => t.id === id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t))
    : lib.tracks;

  const notInViewing = viewingPlaylist ? lib.tracks.filter((t) => !viewingPlaylist.trackIds.includes(t.id)) : [];

  const handleUpload = async (files: File[]) => {
    const result = await uploadLocalTracks(files);
    const { added, skipped } = result;
    const problem = uploadProblem(result);
    if (problem) {
      toast(added > 0 ? `Saved ${some(added, "track")}. ${problem}` : problem, "error");
      return;
    }
    if (added > 0 && skipped > 0) {
      toast(
        `Saved **${added}** ${added === 1 ? "track" : "tracks"} (**${skipped}** ${skipped === 1 ? "duplicate" : "duplicates"} skipped)`,
        "success",
      );
      setShowUpload(false);
    } else if (added > 0) {
      toast(`Saved **${added}** ${added === 1 ? "track" : "tracks"} in your browser`, "success");
      setShowUpload(false);
    } else if (skipped > 0) {
      toast(`All **${skipped}** ${skipped === 1 ? "track is" : "tracks are"} already in your library`, "neutral");
      setShowUpload(false);
    } else {
      toast("No supported audio files found (MP3, FLAC, OGG, WAV, M4A).", "error");
    }
  };

  const handleFolderPick = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setImportingFolder(true);
    try {
      const files = Array.from(fileList);
      const result = await uploadLocalTracks(files);
      const { added, skipped, matchedIds } = result;
      const problem = uploadProblem(result);
      if (problem) toast(problem, "error");
      if (problem && !matchedIds.length) return;
      if (added === 0 && skipped === 0) {
        toast("No supported audio files found in that folder.", "error");
        return;
      }
      const uniqueIds = Array.from(new Set(matchedIds));
      const rel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
      const folderName = rel.split("/")[0]?.trim();
      const dupNote = skipped > 0 ? ` (**${skipped}** ${skipped === 1 ? "duplicate" : "duplicates"} reused)` : "";
      if (folderName) {
        const pl = await createLocalPlaylist(folderName);
        if (pl) {
          for (const id of uniqueIds) await addTrackToLocalPlaylist(pl.id, id);
          setViewingId(pl.id);
          setShowUpload(false);
          toast(`Imported **${uniqueIds.length}** tracks into playlist **${pl.name}**${dupNote}`, "success");
          return;
        }
      }
      setShowUpload(false);
      toast(
        added > 0
          ? `Imported **${added}** tracks from folder${dupNote}`
          : `All **${skipped}** tracks are already in your library`,
        added > 0 ? "success" : "neutral",
      );
    } finally {
      setImportingFolder(false);
      if (folderInputRef.current) folderInputRef.current.value = "";
    }
  };

  const handleCreatePlaylist = async () => {
    const name = newPlName.trim();
    if (!name) return;
    const pl = await createLocalPlaylist(name);
    if (pl) {
      setNewPlName("");
      setViewingId(pl.id);
      toast(`Created playlist **${pl.name}**`, "success");
    }
  };

  const sayYes = async (a: Asking) => {
    try {
      if (a.what === "track") await removeLocalTrack(a.id);
      else if (a.what === "from-playlist") await removeTrackFromLocalPlaylist(a.playlist, a.id);
      else if (a.what === "library") await clearAllLocalTracks();
      else {
        await deleteLocalPlaylist(a.id);
        if (viewingId === a.id) setViewingId("all");
      }
      toast(
        a.what === "library"
          ? "Your music library is empty now"
          : a.what === "from-playlist"
            ? `Removed **${a.name}** from **${a.playlistName}**`
            : `Deleted **${a.name}**`,
        "neutral",
      );
    } catch {
      toast("That couldn't be deleted. Try again.", "error");
    }
  };

  const handleExportPlaylists = () => {
    const json = exportLocalPlaylistsJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "orbit-local-playlists.json";
    a.click();
    URL.revokeObjectURL(url);
    toast("Exported **orbit-local-playlists.json**", "success");
  };

  const handleImportPlaylists = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importLocalPlaylistsJson(text);
      if (res.error) {
        toast(res.error, "error");
        return;
      }
      toast(
        res.missing > 0
          ? `Imported **${res.imported}** playlists (${res.matched} matched, ${res.missing} missing — upload their folder to link)`
          : `Imported **${res.imported}** playlists (${res.matched} tracks matched)`,
        "success",
      );
    } finally {
      if (playlistImportRef.current) playlistImportRef.current.value = "";
    }
  };

  return (
    <div className="grid min-w-0 gap-2.5 overflow-x-hidden">
      {/* Clean single toolbar row matching the Songs / Audio vibe */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Tabs
            label="Playlist"
            value={viewingId}
            onChange={(id) => {
              setViewingId(id);
              setShowAddTrack(false);
            }}
            tabs={[
              { value: "all", label: "All", count: lib.tracks.length },
              ...lib.playlists.map((pl) => ({
                value: pl.id,
                label: lib.activePlaylistId === pl.id && lib.playing ? `${pl.name} (playing)` : pl.name,
                count: pl.trackIds.filter((id) => lib.tracks.some((t) => t.id === id)).length,
              })),
            ]}
          />
          {lib.playlists.length === 0 && (
            <Button
              size="sm"
              variant="ghost"
              icon={<IconPlus />}
              onClick={() => {
                setShowManage(true);
                setShowUpload(false);
              }}
            >
              New playlist
            </Button>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={showManage ? "secondary" : "ghost"}
            onClick={() => {
              setShowManage((v) => !v);
              if (!showManage) setShowUpload(false);
            }}
          >
            Manage
          </Button>
          <Button
            size="sm"
            variant={uploadOpen ? "secondary" : "primary"}
            shape="box"
            icon={<IconUpload className="size-3.5" />}
            onClick={() => {
              setShowUpload((v) => !v);
              if (!showUpload) setShowManage(false);
            }}
          >
            {uploadOpen && lib.tracks.length > 0 ? "Close" : "Upload"}
          </Button>
        </div>
      </div>

      <Text variant="small" className="text-[12px] text-gray" block>
        Local songs stay only in this browser and are not included in backups. Keep your own copy of these audio files.
      </Text>

      {/* Expandable Upload panel (hidden unless Upload is clicked or library is empty) */}
      {uploadOpen && (
        <div className="grid min-w-0 gap-2 rounded-[12px] border border-line bg-sheet-2/50 p-3">
          <FileInput
            accept="audio/*,.mp3,.flac,.ogg,.wav,.m4a,.aac,.opus,.webm"
            multiple
            files={emptyFiles}
            onChange={(files) => void handleUpload(files)}
            title="Drop audio files here"
            description="MP3, FLAC, OGG, WAV, M4A · saved privately in your browser"
            buttonLabel="Choose files"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              ref={folderInputRef}
              type="file"
              multiple
              // @ts-expect-error webkitdirectory is supported across modern browsers for folder batch upload
              webkitdirectory=""
              className="hidden"
              onChange={(e) => void handleFolderPick(e.target.files)}
            />
            <Button
              size="sm"
              variant="secondary"
              shape="box"
              icon={<IconBox className="size-4" />}
              onClick={() => folderInputRef.current?.click()}
              disabled={importingFolder}
            >
              {importingFolder ? "Importing folder…" : "Upload entire folder"}
            </Button>
            <Text variant="small" className="text-[12px] text-gray">
              Creates a playlist named after the folder automatically.
            </Text>
          </div>
        </div>
      )}

      {/* Expandable Manage panel (Create playlist, Export/Import JSON, Clear library) */}
      {showManage && (
        <div className="grid min-w-0 gap-2 rounded-[12px] border border-line bg-sheet-2/50 p-3">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <TextField
              aria-label="New playlist name"
              placeholder="New playlist name…"
              value={newPlName}
              onChange={(e) => setNewPlName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleCreatePlaylist();
                }
              }}
            />
            <Button
              size="sm"
              variant="primary"
              shape="box"
              icon={<IconPlus />}
              onClick={() => void handleCreatePlaylist()}
            >
              Create
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={playlistImportRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void handleImportPlaylists(e.target.files)}
              />
              <Button size="sm" variant="ghost" onClick={handleExportPlaylists} disabled={lib.playlists.length === 0}>
                Export playlists JSON
              </Button>
              <Button size="sm" variant="ghost" onClick={() => playlistImportRef.current?.click()}>
                Import playlists JSON
              </Button>
            </div>
            {lib.tracks.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setAsking({ what: "library", count: lib.tracks.length })}
              >
                Clear library
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Selected playlist actions */}
      {viewingPlaylist && (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-[10px] bg-sheet-2/40 px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="primary"
              shape="box"
              icon={<IconPlay />}
              onClick={() => playLocalPlaylist(viewingPlaylist.id)}
            >
              Play playlist
            </Button>
            <Button
              size="sm"
              variant="secondary"
              shape="box"
              icon={<IconPlus />}
              onClick={() => {
                queueLocalPlaylist(viewingPlaylist.id);
                toast(`Queued **${viewingPlaylist.name}**`, "success");
              }}
            >
              Queue all
            </Button>
            {notInViewing.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setShowAddTrack((v) => !v)}>
                {showAddTrack ? "Done" : "+ Add tracks"}
              </Button>
            )}
          </div>
          <IconButton
            label={`Delete ${viewingPlaylist.name}`}
            size="sm"
            onClick={() => setAsking({ what: "playlist", id: viewingPlaylist.id, name: viewingPlaylist.name })}
          >
            <IconTrash className="size-4" />
          </IconButton>
        </div>
      )}

      {viewingPlaylist && showAddTrack && notInViewing.length > 0 && (
        <div className="grid min-w-0 grid-cols-2 gap-1.5 max-[640px]:grid-cols-1">
          {notInViewing.map((t) => (
            <Button
              key={t.id}
              size="sm"
              shape="box"
              variant="secondary"
              icon={<IconPlus />}
              onClick={() => void addTrackToLocalPlaylist(viewingPlaylist.id, t.id)}
              className="min-w-0 justify-start"
            >
              <span title={t.name} className="truncate">
                {txt(t.name)}
              </span>
            </Button>
          ))}
        </div>
      )}

      {/* Track grid — matches Songs & Audio tiles */}
      {visibleTracks.length > 0 && (
        <div className="grid min-w-0 grid-cols-2 gap-2 max-[680px]:grid-cols-1">
          {visibleTracks.map((t, idx) => {
            const on = lib.activeTrackId === t.id;
            const playing = on && lib.playing;
            const memberOf = viewingPlaylist
              ? []
              : lib.playlists.filter((pl) => pl.trackIds.includes(t.id)).map((pl) => pl.name);
            return (
              <SoundTile
                key={t.id}
                name={t.name}
                about={[t.duration > 0 ? songTime(t.duration) : "Local", ...memberOf].join(" · ")}
                icon={<IconMusic />}
                tone={TONES[idx % TONES.length]}
                playing={playing}
                onClick={() => (playing ? toggleLocalLibraryPlay() : playLocalTrack(t.id, viewingPlaylist?.id ?? null))}
                action={
                  <>
                    <QueueButton
                      name={t.name}
                      queue={lib.queue}
                      blocked={(lib.queue.length ? lib.queue[lib.queue.length - 1] : lib.activeTrackId) === t.id}
                      onQueue={() => addToLocalQueue(t.id)}
                    />
                    <IconButton
                      label={viewingPlaylist ? `Remove from ${viewingPlaylist.name}` : `Delete ${t.name}`}
                      size="sm"
                      className="size-7 shrink-0"
                      onClick={() =>
                        setAsking(
                          viewingPlaylist
                            ? {
                                what: "from-playlist",
                                id: t.id,
                                name: t.name,
                                playlist: viewingPlaylist.id,
                                playlistName: viewingPlaylist.name,
                              }
                            : { what: "track", id: t.id, name: t.name },
                        )
                      }
                    >
                      <IconTrash className="size-3.5" />
                    </IconButton>
                  </>
                }
              />
            );
          })}
        </div>
      )}

      {/* Up-Next Queue (only when queued tracks exist) */}
      <QueueList
        items={lib.queue.flatMap((trackId, idx) => {
          const t = lib.tracks.find((x) => x.id === trackId);
          return t ? [{ key: `${trackId}-${idx}`, name: t.name }] : [];
        })}
        onMove={reorderLocalQueue}
        onRemove={removeFromLocalQueue}
        onPlayNext={nextLocalLibraryTrack}
        onClear={clearLocalQueue}
      />

      {asking && (
        <YesNoDialog
          open
          onClose={() => setAsking(null)}
          title={
            asking.what === "library"
              ? "Delete all your songs?"
              : asking.what === "from-playlist"
                ? "Remove this song from the playlist?"
                : asking.what === "playlist"
                  ? "Delete this playlist?"
                  : "Delete this song?"
          }
          yesLabel={asking.what === "from-playlist" ? "Yes, remove" : "Yes, delete"}
          onYes={() => sayYes(asking)}
        >
          {asking.what === "library"
            ? `${some(asking.count, "song")} will go from this browser, and your playlists will be empty. Backups don't hold songs, so this cannot be undone.`
            : asking.what === "from-playlist"
              ? `**${asking.name}** leaves **${asking.playlistName}**. The song stays in your library.`
              : asking.what === "playlist"
                ? `**${asking.name}** will go. Its songs stay in your library.`
                : `**${asking.name}** will go from this browser. Backups don't hold songs, so this cannot be undone.`}
        </YesNoDialog>
      )}
    </div>
  );
}
