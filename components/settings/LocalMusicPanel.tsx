"use client";
// Persistent local music library + custom playlists, styled cleanly to match the Songs and Audio tabs.
// The upload dropzone and playlist management tools stay tucked behind compact toolbar buttons unless opened
// (or when the library is empty), keeping the track list front and center.

import { useEffect, useRef, useState } from "react";
import {
  IconBox,
  IconMusic,
  IconPauseFill,
  IconPlay,
  IconPlus,
  IconRepeat,
  IconSkip,
  IconSkipBack,
  IconTrash,
  IconUpload,
  IconX,
} from "@/components/icons";
import { Button, FileInput, IconButton, Switch, Text, TextField, useToast } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import {
  addToLocalQueue,
  addTrackToLocalPlaylist,
  clearAllLocalTracks,
  clearLocalQueue,
  createLocalPlaylist,
  cycleLocalLoop,
  deleteLocalPlaylist,
  exportLocalPlaylistsJson,
  hydrateLocalLibrary,
  importLocalPlaylistsJson,
  nextLocalLibraryTrack,
  playLocalPlaylist,
  playLocalTrack,
  prevLocalLibraryTrack,
  queueLocalPlaylist,
  removeFromLocalQueue,
  removeLocalTrack,
  removeTrackFromLocalPlaylist,
  seekLocalLibrary,
  toggleLocalAutoplay,
  toggleLocalLibraryPlay,
  toggleLocalShuffle,
  uploadLocalTracks,
  useLocalLibrary,
  type LoopMode,
} from "@/lib/localLibrary";

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

const LOOP_LABEL: Record<LoopMode, string> = {
  off: "Loop: Off",
  all: "Loop: All",
  one: "Loop: One",
};

const TILE_COLOURS = ["bg-brick", "bg-pond", "bg-leaf", "bg-plum", "bg-indigo", "bg-wood"];

export function LocalMusicPanel() {
  const lib = useLocalLibrary();
  const toast = useToast();
  const [emptyFiles] = useState<File[]>([]);
  const [newPlName, setNewPlName] = useState("");
  const [viewingId, setViewingId] = useState<string | "all">("all");
  const [showUpload, setShowUpload] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [showAddTrack, setShowAddTrack] = useState(false);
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
    const count = await uploadLocalTracks(files);
    if (count > 0) {
      toast(`Saved **${count}** ${count === 1 ? "track" : "tracks"} in your browser`, "success");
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
      const beforeIds = new Set(lib.tracks.map((t) => t.id));
      const count = await uploadLocalTracks(files);
      if (count === 0) {
        toast("No supported audio files found in that folder.", "error");
        return;
      }
      const rel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
      const folderName = rel.split("/")[0]?.trim();
      if (folderName) {
        const pl = await createLocalPlaylist(folderName);
        if (pl) {
          const newest = await (await import("@/lib/localMusicDb"))
            .dbGetAllTracks()
            .then((rows) => rows.filter((r) => !beforeIds.has(r.id)).map((r) => r.id));
          for (const id of newest) await addTrackToLocalPlaylist(pl.id, id);
          setViewingId(pl.id);
          setShowUpload(false);
          toast(`Imported **${count}** tracks into playlist **${pl.name}**`, "success");
          return;
        }
      }
      setShowUpload(false);
      toast(`Imported **${count}** tracks from folder`, "success");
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

  const handleDeletePlaylist = async (id: string, name: string) => {
    await deleteLocalPlaylist(id);
    if (viewingId === id) setViewingId("all");
    toast(`Deleted **${name}**`, "neutral");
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
          <button
            type="button"
            onClick={() => {
              setViewingId("all");
              setShowAddTrack(false);
            }}
            className={cx(
              "cursor-pointer rounded-full border px-3 py-1 text-[12.5px] font-semibold transition-colors duration-150",
              viewingId === "all"
                ? "border-accent bg-accent text-on-accent"
                : "border-line bg-sheet-2/70 text-ink hover:border-gray",
            )}
          >
            All ({lib.tracks.length})
          </button>
          {lib.playlists.map((pl) => {
            const selected = viewingId === pl.id;
            const isPlayingPl = lib.activePlaylistId === pl.id && lib.playing;
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  setViewingId(pl.id);
                  setShowAddTrack(false);
                }}
                className={cx(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-semibold transition-colors duration-150",
                  selected
                    ? "border-accent bg-accent text-on-accent"
                    : "border-line bg-sheet-2/70 text-ink hover:border-gray",
                  isPlayingPl && !selected && "ring-2 ring-accent/60",
                )}
              >
                {isPlayingPl && (
                  <span
                    className={cx("size-1.5 shrink-0 rounded-full", selected ? "bg-on-accent" : "bg-accent")}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {pl.name} ({pl.trackIds.filter((id) => lib.tracks.some((t) => t.id === id)).length})
                </span>
              </button>
            );
          })}
          {lib.playlists.length === 0 && (
            <button
              type="button"
              onClick={() => {
                setShowManage(true);
                setShowUpload(false);
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-dashed border-line bg-transparent px-3 py-1 text-[12.5px] font-medium text-gray hover:border-accent hover:text-ink"
            >
              <IconPlus className="size-3" />
              New playlist
            </button>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Switch label="Autoplay" checked={lib.autoplay} onChange={toggleLocalAutoplay} />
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
              <Button size="sm" variant="ghost" onClick={() => void clearAllLocalTracks()}>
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
            onClick={() => void handleDeletePlaylist(viewingPlaylist.id, viewingPlaylist.name)}
          >
            <IconTrash className="size-4" />
          </IconButton>
        </div>
      )}

      {viewingPlaylist && showAddTrack && notInViewing.length > 0 && (
        <div className="grid min-w-0 grid-cols-2 gap-1.5 max-[640px]:grid-cols-1">
          {notInViewing.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => void addTrackToLocalPlaylist(viewingPlaylist.id, t.id)}
              className="flex min-w-0 cursor-pointer items-center gap-2 rounded-[10px] border border-dashed border-line bg-sheet-2/40 px-2.5 py-2 text-left hover:border-accent hover:bg-sheet-2"
            >
              <IconPlus className="size-3.5 shrink-0 text-accent" />
              <span title={t.name} className="truncate text-[13px] font-medium text-ink">
                {t.name}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Track grid — matches Songs & Audio tiles */}
      {visibleTracks.length > 0 && (
        <div className="grid min-w-0 grid-cols-2 gap-2 max-[680px]:grid-cols-1">
          {visibleTracks.map((t, idx) => {
            const on = lib.activeTrackId === t.id;
            const tileBg = TILE_COLOURS[idx % TILE_COLOURS.length];
            const memberOf = viewingPlaylist
              ? []
              : lib.playlists.filter((pl) => pl.trackIds.includes(t.id)).map((pl) => pl.name);
            const metaText = [
              t.duration > 0 ? fmtSec(t.duration) : "Local",
              !viewingPlaylist && memberOf.length > 0 ? memberOf.join(", ") : null,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <div
                key={t.id}
                className={cx(
                  "group flex min-h-[52px] min-w-0 items-center gap-2.5 overflow-hidden rounded-[12px] bg-sheet-2 px-2.5 py-2 transition-colors duration-150 hover:bg-line",
                  on && "ring-2 ring-inset ring-accent/55",
                )}
              >
                <button
                  type="button"
                  onClick={() => playLocalTrack(t.id, viewingPlaylist?.id ?? null)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 border-0 bg-transparent p-0 text-left"
                >
                  <span
                    className={cx(
                      "grid size-9 shrink-0 place-items-center rounded-[10px] text-cream transition-colors duration-150",
                      on ? "bg-accent text-on-accent" : tileBg,
                    )}
                    aria-hidden="true"
                  >
                    {on && lib.playing ? (
                      <IconPauseFill className="size-4" />
                    ) : on ? (
                      <IconPlay className="size-4" />
                    ) : (
                      <IconMusic className="size-4" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      title={t.name}
                      className={cx(
                        "block truncate text-sm leading-tight font-semibold",
                        on ? "text-accent" : "text-ink",
                      )}
                    >
                      {t.name}
                    </span>
                    <span title={metaText} className="block truncate text-[12px] leading-snug text-gray tabular-nums">
                      {metaText}
                    </span>
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-0.5">
                  <IconButton
                    label={`Queue ${t.name}`}
                    size="sm"
                    onClick={() => {
                      addToLocalQueue(t.id);
                      toast(`Queued **${t.name}**`, "success");
                    }}
                  >
                    <IconPlus className="size-3.5" />
                  </IconButton>
                  <IconButton
                    label={viewingPlaylist ? `Remove from ${viewingPlaylist.name}` : `Delete ${t.name}`}
                    size="sm"
                    onClick={() => {
                      if (viewingPlaylist) void removeTrackFromLocalPlaylist(viewingPlaylist.id, t.id);
                      else void removeLocalTrack(t.id);
                    }}
                  >
                    <IconTrash className="size-3.5" />
                  </IconButton>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Compact Now Playing seek & transport strip (only while a track is active) */}
      {activeTrack && (
        <div className="grid min-w-0 gap-2 overflow-hidden rounded-[12px] border border-line bg-sheet-2/45 px-3 py-2.5">
          <div className="flex min-w-0 items-center justify-between gap-2 text-[12px]">
            <span title={activeTrack.name} className="truncate font-semibold text-ink">
              {activeTrack.name}
            </span>
            <span className="shrink-0 rounded-full bg-sheet px-2 py-0.5 text-[11px] font-semibold text-gray">
              {lib.activePlaylistId
                ? (lib.playlists.find((p) => p.id === lib.activePlaylistId)?.name ?? "All tracks")
                : "All tracks"}
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <Text variant="small" className="w-9 shrink-0 font-mono text-[11px] text-gray tabular-nums">
              {fmtSec(lib.currentTime)}
            </Text>
            <input
              type="range"
              min={0}
              max={Math.max(1, lib.duration)}
              step={1}
              value={Math.min(lib.currentTime, lib.duration || 0)}
              aria-label="Seek position"
              onChange={(e) => seekLocalLibrary(Number(e.target.value))}
              className="block h-5 w-full min-w-0 flex-1 cursor-pointer accent-accent"
            />
            <Text variant="small" className="w-9 shrink-0 text-right font-mono text-[11px] text-gray tabular-nums">
              {fmtSec(lib.duration)}
            </Text>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <IconButton label="Previous track" size="sm" onClick={prevLocalLibraryTrack}>
                <IconSkipBack className="size-4" />
              </IconButton>
              <IconButton
                label={lib.playing ? "Pause" : "Play"}
                size="sm"
                variant="outline"
                onClick={toggleLocalLibraryPlay}
              >
                {lib.playing ? <IconPauseFill className="size-4" /> : <IconPlay className="size-4" />}
              </IconButton>
              <IconButton label="Next track" size="sm" onClick={nextLocalLibraryTrack}>
                <IconSkip className="size-4" />
              </IconButton>
            </div>
            <div className="flex items-center gap-1.5">
              <IconButton
                label={LOOP_LABEL[lib.loop]}
                size="sm"
                variant={lib.loop !== "off" ? "outline" : "ghost"}
                onClick={cycleLocalLoop}
                className={lib.loop !== "off" ? "text-accent" : "text-gray"}
              >
                <IconRepeat mode={lib.loop} className="size-4" />
              </IconButton>
              <Button size="sm" variant={lib.shuffle ? "secondary" : "ghost"} onClick={toggleLocalShuffle}>
                {lib.shuffle ? "Shuffle: On" : "Shuffle"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Up-Next Queue (only when queued tracks exist) */}
      {lib.queue.length > 0 && (
        <div className="grid min-w-0 gap-1.5 rounded-[12px] border border-line bg-sheet-2/35 p-3">
          <div className="flex items-center justify-between gap-2">
            <Text variant="small" className="font-bold text-ink">
              Up next ({lib.queue.length})
            </Text>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="secondary" shape="box" icon={<IconSkip />} onClick={nextLocalLibraryTrack}>
                Play next
              </Button>
              <Button size="sm" variant="ghost" onClick={clearLocalQueue}>
                Clear
              </Button>
            </div>
          </div>
          <div className="grid min-w-0 gap-1">
            {lib.queue.map((trackId, idx) => {
              const t = lib.tracks.find((x) => x.id === trackId);
              if (!t) return null;
              return (
                <div
                  key={`${trackId}-${idx}`}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-[8px] bg-sheet/70 px-2.5 py-1.5"
                >
                  <span title={t.name} className="truncate text-[12.5px] font-medium text-ink">
                    {t.name}
                  </span>
                  <IconButton label={`Remove ${t.name} from queue`} size="sm" onClick={() => removeFromLocalQueue(idx)}>
                    <IconX className="size-3.5" />
                  </IconButton>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
