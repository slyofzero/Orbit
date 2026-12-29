"use client";
// Reminder shown after importing a progress.json backup whose previous session had local playlists/songs.
// Audio blobs cannot be exported inside a JSON backup, so this lists what is missing in this browser and
// offers a shortcut to Settings -> Sounds -> Playlists to re-upload them.

import { useEffect, useState } from "react";
import { Button, Dialog, Text } from "@/components/ui";
import { IconMusic } from "@/components/icons";
import {
  MISSING_MUSIC_EVENT,
  OPEN_SETTINGS_EVENT,
  clearPendingMissingMusic,
  readPendingMissingMusic,
  type MissingMusicReport,
} from "@/lib/musicBackup";

const MAX_SHOWN_TRACKS = 8;

export function MissingMusicModal() {
  const [report, setReport] = useState<MissingMusicReport | null>(null);

  useEffect(() => {
    const pending = readPendingMissingMusic();
    if (pending) setReport(pending);
    const onShow = () => {
      const next = readPendingMissingMusic();
      if (next) setReport(next);
    };
    window.addEventListener(MISSING_MUSIC_EVENT, onShow);
    return () => window.removeEventListener(MISSING_MUSIC_EVENT, onShow);
  }, []);

  const dismiss = () => {
    clearPendingMissingMusic();
    setReport(null);
  };

  const openSounds = () => {
    clearPendingMissingMusic();
    setReport(null);
    window.dispatchEvent(new CustomEvent(OPEN_SETTINGS_EVENT, { detail: "sounds" }));
  };

  return (
    <Dialog open={report !== null} onClose={dismiss} title="Local playlists not included" tint="#564a86" size="md">
      {report && (
        <div className="grid gap-4">
          <Text block>
            {`Your previous Orbit session had **${report.totalMissing}** ${report.totalMissing === 1 ? "song" : "songs"} that ${report.totalMissing === 1 ? "isn't" : "aren't"} in this browser yet. Audio files can't be saved inside a JSON backup, so you'll need to re-upload them under **Settings → Music → Playlists**.`}
          </Text>

          <div className="grid max-h-[260px] gap-2.5 overflow-y-auto pr-1">
            {report.missingPlaylists.map((pl) => {
              const shown = pl.tracks.slice(0, MAX_SHOWN_TRACKS);
              const extra = pl.tracks.length - shown.length;
              return (
                <div key={pl.name} className="grid gap-1.5 rounded-[12px] border border-line bg-sheet-2/70 p-3">
                  <div className="flex items-center gap-2">
                    <IconMusic className="size-4 shrink-0 text-accent" />
                    <Text className="font-medium text-ink">{pl.name}</Text>
                    <Text variant="small" className="ml-auto text-gray">
                      {`${pl.tracks.length} ${pl.tracks.length === 1 ? "song" : "songs"}`}
                    </Text>
                  </div>
                  <div className="grid gap-0.5 pl-6">
                    {shown.map((t, i) => (
                      <Text key={`${pl.name}-${i}-${t.name}`} variant="small" className="truncate text-gray">
                        {t.name}
                      </Text>
                    ))}
                    {extra > 0 && (
                      <Text variant="small" className="text-gray">
                        {`and ${extra} more…`}
                      </Text>
                    )}
                  </div>
                </div>
              );
            })}

            {report.missingUnplaylisted.length > 0 && (
              <div className="grid gap-1.5 rounded-[12px] border border-line bg-sheet-2/70 p-3">
                <div className="flex items-center gap-2">
                  <IconMusic className="size-4 shrink-0 text-accent" />
                  <Text className="font-medium text-ink">Other saved songs</Text>
                  <Text variant="small" className="ml-auto text-gray">
                    {`${report.missingUnplaylisted.length} ${report.missingUnplaylisted.length === 1 ? "song" : "songs"}`}
                  </Text>
                </div>
                <div className="grid gap-0.5 pl-6">
                  {report.missingUnplaylisted.slice(0, MAX_SHOWN_TRACKS).map((t, i) => (
                    <Text key={`unpl-${i}-${t.name}`} variant="small" className="truncate text-gray">
                      {t.name}
                    </Text>
                  ))}
                  {report.missingUnplaylisted.length > MAX_SHOWN_TRACKS && (
                    <Text variant="small" className="text-gray">
                      {`and ${report.missingUnplaylisted.length - MAX_SHOWN_TRACKS} more…`}
                    </Text>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            <Button variant="ghost" onClick={dismiss}>
              Dismiss
            </Button>
            <Button variant="primary" onClick={openSounds}>
              Open Music
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
