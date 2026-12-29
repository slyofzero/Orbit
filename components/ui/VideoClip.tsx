"use client";
// A YouTube video played inside Orbit with Orbit's own player around it, set to the parts to watch (`parts`, from a
// routine step's video, lib/routineFile.ts RoutineLink): it opens at the first part (optional or not), and every part
// is marked on the progress bar: main parts in yellow, optional ones in pink. When the playhead plays past a part's
// end the video does NOT stop: buttons come up at the bottom right, just above the progress bar (Previous, Replay, an
// optional part, Next), with a bar that runs out before they go; Loop the part (settings menu) goes round the part instead. Previous / Next part buttons sit on the bar.
// The bar also shows the buffered stretch, how much of each part has played, and the time under the cursor.
// Controls: play / pause, back / forward 10 s, previous / next part, volume (mute, slider), time, the part the
// playhead is in, captions, caption size (50% to 200%), a speed slider and loop (the settings menu), Open on YouTube
// and fullscreen (the whole player, so these controls stay). They hide while it plays and the mouse rests.
// Keys while the player has focus: Space / K play, J / L 10 s, ← / → 5 s, ↑ / ↓ volume, M mute, F fullscreen,
// C captions, + / − caption size, < / > speed, 0–9 a tenth of the way, P the start of the part, Shift+N / Shift+P
// the next / previous part.
//
// YouTube's own controls are switched off (its IFrame API, www.youtube.com/iframe_api, loaded once on the first
// video opened): its frame belongs to another site, so Orbit can't restyle or hide anything inside it, only cover or
// crop it. So: Orbit's own cover before the first play (the thumbnail and `title`) and at the end (no suggested
// videos); while captions are off or it isn't playing, and for the first seconds after it starts, resumes or jumps
// (when YouTube shows its bars whatever its settings), the frame is twice the player's height and centred, so the
// title bar, the logo, share
// and the "More videos" shelf YouTube shows at its edges fall outside the player (the picture itself stays the same
// size); the mouse never reaches the frame, so YouTube's hover overlays never show. The title shown is `title` (the
// AI's own title for what to watch), never YouTube's. Video quality can't be set from code (YouTube's API ignores
// it now), but YouTube's own settings menu still offers it: Quality (settings menu) builds the player again with
// YouTube's controls on, at the same time, and hands the mouse to YouTube until "Back to Orbit's player" (or Esc).
// That video keeps YouTube's controls from then on (behind Orbit's, cropped as above), so the choice isn't lost.
// Speed and captions start from `defaults` (the user's choices, Settings → Videos), as does opening full screen on
// play; volume carries over to the next video in the tab. Logic: lib/video.ts.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useHush } from "@/lib/ambient";
import {
  IconBack10,
  IconCaptions,
  IconCheck,
  IconExternal,
  IconForward10,
  IconFullscreen,
  IconFullscreenExit,
  IconPauseFill,
  IconPlay,
  IconQuality,
  IconRefresh,
  IconRepeat,
  IconSettings,
  IconSkip,
  IconSkipBack,
  IconVolume,
  IconVolumeLow,
  IconVolumeMute,
  IconX,
} from "@/components/icons";
import { Spinner } from "@/components/ui/Button";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { linkAt } from "@/lib/routineFile";
import {
  afterPart,
  CAPTION_SIZES,
  captionLabel,
  crossedPart,
  firstFrom,
  nextPart,
  partAt,
  partEnd,
  partLabel,
  partNumber,
  playerTime,
  prevPart,
  RATES,
  rateLabel,
  SPEED,
  stepCaption,
  stepRate,
  rateIsOff,
  type VideoPart,
} from "@/lib/video";

// The parts of YouTube's IFrame API used here.
type YTPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoLoadedFraction(): number;
  getVolume(): number;
  setVolume(v: number): void;
  isMuted(): boolean;
  mute(): void;
  unMute(): void;
  getPlaybackRate(): number;
  setPlaybackRate(r: number): void;
  getAvailablePlaybackRates(): number[];
  loadModule?(name: string): void;
  unloadModule?(name: string): void;
  setOption?(module: string, option: string, value: unknown): void;
  getOption?(module: string, option: string): unknown;
  getIframe(): HTMLIFrameElement;
  destroy(): void;
};
type YTApi = {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady?: () => void;
        onStateChange?: (e: { data: number }) => void;
        onError?: (e: { data: number }) => void;
        onApiChange?: () => void;
        onPlaybackRateChange?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
};
declare global {
  interface Window {
    YT?: YTApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}
const ENDED = 0;
const PLAYING = 1;
const BUFFERING = 3;
const PART_OVER_MS = 15000; // how long the end-of-part buttons stay (playing time: a pause holds them)
const CLEAR_MS = 4500; // how long YouTube's own bars can show after the video starts or resumes

let api: Promise<YTApi> | null = null;
function loadApi(): Promise<YTApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  api ??= new Promise<YTApi>((resolve, reject) => {
    const before = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      before?.();
      resolve(window.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => {
      api = null;
      s.remove();
      reject(new Error("YouTube didn't load"));
    };
    document.head.appendChild(s);
  });
  return api;
}

// Volume carries from one video to the next in this tab; speed and captions start from `defaults` every time.
const remembered = { volume: 100, muted: false };

/** Captions on, at `size`: after they were switched off YouTube can come back with no track chosen, so pick one
 *  (English first, else the first the video has). Unofficial parts of YouTube's API: if they're missing, nothing. */
/** Set a speed even when YouTube's player believes it's already set (and would skip it): another speed first, then
 * the one wanted, so the video itself is told again. */
function forceRate(p: YTPlayer, rate: number) {
  p.setPlaybackRate(rate === 1 ? 1.25 : 1);
  window.setTimeout(() => p.setPlaybackRate(rate), 60);
}

function showCaptions(p: YTPlayer, size: number) {
  p.loadModule?.("captions");
  p.setOption?.("captions", "fontSize", size);
  const track = p.getOption?.("captions", "track") as { languageCode?: string } | undefined;
  const list = p.getOption?.("captions", "tracklist") as { languageCode: string }[] | undefined;
  if (!track?.languageCode && list?.length) {
    const pick = list.find((t) => t.languageCode.startsWith("en")) ?? list[0];
    p.setOption?.("captions", "track", { languageCode: pick.languageCode });
  }
}

const ENDED_STATE = ENDED;

/** `url` is the video's own address (for Open on YouTube). Give the parts to watch in `parts` (seconds, in order of
 *  `from`), or one part as `from` / `to`; none = the whole video. */
export function VideoClip({
  videoId,
  url,
  title,
  parts: partsIn,
  from,
  to,
  goTo,
  autoPlay = true,
  defaults,
  className,
}: {
  videoId: string;
  url: string;
  /** shown over the top of the player in place of YouTube's own title */
  title?: string;
  parts?: readonly VideoPart[];
  from?: number | null;
  to?: number | null;
  /** jump to part `part` and play; a new `key` jumps again (the part list beside the player) */
  goTo?: { part: number; key: number } | null;
  autoPlay?: boolean;
  /** what the video starts with: speed, caption size (YouTube's -2 to 2: 50% to 200%), captions on or off, and
   *  whether pressing play opens it full screen. The Routine view passes the user's choices (Settings → Videos,
   *  lib/video.ts `videoDefaults`); left out, normal. */
  defaults?: { rate: number; captionSize: number; captions: boolean; fullscreen?: boolean };
  className?: string;
}) {
  const parts = useMemo<VideoPart[]>(
    () =>
      partsIn
        ? [...partsIn]
        : from != null || to != null
          ? [{ from: from ?? 0, to: to ?? null, optional: false, note: null }]
          : [],
    [partsIn, from, to],
  );
  const startAt = firstFrom(parts);
  const shell = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [state, setState] = useState(-1);
  const [started, setStarted] = useState(false);
  const [time, setTime] = useState(startAt);
  const [duration, setDuration] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [volume, setVolumeState] = useState(remembered.volume);
  const [muted, setMuted] = useState(remembered.muted);
  const [rate, setRateState] = useState(1); // the speed the video really plays at, read back from YouTube
  const [rates, setRates] = useState<number[]>(RATES);
  const [captions, setCaptions] = useState(false);
  const [captionSize, setCaptionSizeState] = useState(defaults?.captionSize ?? 0);
  // The speed the student wants (the default, or what they picked in the menu). YouTube can drop a speed (after an
  // ad or a reload), so it's applied again whenever the video plays at another one, as long as the video offers it.
  // The badge and the menu always show the real speed, never just the wish.
  const rateRef = useRef(defaults?.rate ?? 1);
  const kicks = useRef(0); // times the speed was forced because the video really played at another one
  const sizeRef = useRef(captionSize);
  sizeRef.current = captionSize;
  const startRef = useRef(defaults);
  startRef.current = defaults;
  const captionsRef = useRef(captions);
  captionsRef.current = captions;
  const partsRef = useRef(parts);
  partsRef.current = parts;
  const [loop, setLoop] = useState(false);
  const [reached, setReached] = useState<number | null>(null); // the part whose end was just played past
  const [menu, setMenu] = useState(false);
  const [full, setFull] = useState(false);
  const [awake, setAwake] = useState(true);
  const [hover, setHover] = useState<number | null>(null); // fraction of the bar under the cursor
  const [drag, setDrag] = useState<number | null>(null); // fraction while dragging the bar
  const [flash, setFlash] = useState<{ key: number; text: string } | null>(null);
  const loopRef = useRef(loop);
  loopRef.current = loop;
  // YouTube's own controls, for its quality menu (Quality in the settings menu). `ytFor`: the video whose player was
  // built with them on (it keeps them, hidden behind Orbit's, so a quality picked there stays); `ytOn`: they're in
  // front now and get the mouse. `resume`: where to carry on when the player is built again for them.
  const [ytFor, setYtFor] = useState<string | null>(null);
  const [ytOn, setYtOn] = useState(false);
  const ytBuilt = ytFor === videoId;
  const yt = ytOn && ytBuilt;
  const ytRef = useRef(yt);
  ytRef.current = yt;
  const resume = useRef<{ at: number; play: boolean } | null>(null);
  const playing = state === PLAYING || state === BUFFERING;
  useHush(playing); // the ambient sounds make way for the video
  const ended = state === ENDED_STATE;
  // YouTube shows its title bar, share / watch later and "More videos" for a few seconds each time the video starts
  // or resumes (and after a seek), whatever its settings. So the frame stays cropped (see below) until it has played
  // for CLEAR_MS without a stop. Then, with captions on, it is shown whole, so captions at the bottom of the frame are
  // visible. With captions off it stays cropped: changing the frame's size makes the picture stutter.
  const [clear, setClear] = useState(false);
  useEffect(() => {
    setClear(false);
    if (state !== PLAYING) return;
    const t = setTimeout(() => setClear(true), CLEAR_MS);
    return () => clearTimeout(t);
  }, [state]);

  const goFull = () => {
    if (!document.fullscreenElement) void shell.current?.requestFullscreen?.().catch(() => undefined);
  };

  // Build the player (YouTube swaps a div of ours for its iframe; React never touches that div).
  useEffect(() => {
    const host = box.current;
    if (!host) return;
    let gone = false;
    let captionsAgain = false;
    let refusedSaid = false;
    kicks.current = 0;
    setReady(false);
    setFailed(null);
    setReached(null);
    if (!resume.current) setStarted(false);
    const el = document.createElement("div");
    host.appendChild(el);
    loadApi()
      .then((YT) => {
        if (gone) return;
        player.current = new YT.Player(el, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            start: Math.floor(startAt),
            controls: ytBuilt ? 1 : 0,
            disablekb: 1,
            fs: 0,
            rel: 0,
            iv_load_policy: 3,
            playsinline: 1,
            modestbranding: 1,
          },
          events: {
            onReady: () => {
              const p = player.current;
              if (gone || !p) return;
              p.getIframe().tabIndex = -1;
              p.setVolume(remembered.volume);
              if (remembered.muted) p.mute();
              else p.unMute();
              const list = p.getAvailablePlaybackRates?.() ?? [];
              if (list.length > 1) setRates(list);
              const start = startRef.current;
              rateRef.current = start?.rate ?? 1;
              p.setPlaybackRate(rateRef.current);
              setCaptionSizeState(start?.captionSize ?? 0);
              sizeRef.current = start?.captionSize ?? 0;
              if (start?.captions) {
                showCaptions(p, sizeRef.current);
                setCaptions(true);
                captionsRef.current = true;
              }
              setDuration(p.getDuration());
              setReady(true);
              const back = resume.current;
              resume.current = null;
              if (back) {
                p.seekTo(back.at, true);
                if (back.play) p.playVideo();
              } else if (autoPlay) p.playVideo();
            },
            onStateChange: (e) => {
              if (gone) return;
              setState(e.data);
              if (e.data === PLAYING) {
                setStarted(true);
                const p = player.current;
                if (p) {
                  const list = p.getAvailablePlaybackRates?.() ?? [];
                  if (list.length > 1) setRates(list);
                  if (p.getPlaybackRate() !== rateRef.current && list.includes(rateRef.current))
                    p.setPlaybackRate(rateRef.current);
                  else if (list.length && !list.includes(rateRef.current) && !refusedSaid) {
                    refusedSaid = true;
                    say(`This video doesn't offer ${rateLabel(rateRef.current)}`);
                  }
                  // On the first play, make the captions match the button: YouTube can drop captions asked for
                  // before it, and can also show them by itself (the video's or the viewer's own choice).
                  // The speed is set again too: Firefox resets the video to 1x as it starts, while YouTube's player
                  // still reports the speed asked for, so asking for the same speed again would change nothing.
                  if (!captionsAgain) {
                    captionsAgain = true;
                    window.setTimeout(() => {
                      if (!gone && player.current === p && rateRef.current !== 1) forceRate(p, rateRef.current);
                    }, 400);
                    if (captionsRef.current) {
                      showCaptions(p, sizeRef.current);
                    } else p.unloadModule?.("captions");
                  }
                }
              }
              if (e.data === ENDED) {
                setAwake(true);
                setReached(null);
              }
            },
            onPlaybackRateChange: (e) => {
              if (gone) return;
              // A speed picked in YouTube's own menu is the one wanted now (else Orbit would set its own back).
              if (ytRef.current) rateRef.current = e.data;
              setRateState(e.data);
            },
            // The captions module loads after it's asked for: set the size once it's there.
            onApiChange: () => {
              const p = player.current;
              if (!gone && p && captionsRef.current) showCaptions(p, sizeRef.current);
            },
            onError: (e) =>
              !gone &&
              setFailed(
                e.data === 101 || e.data === 150
                  ? "The video's owner doesn't let it play on other sites."
                  : "This video can't be played here.",
              ),
          },
        });
      })
      .catch(() => !gone && setFailed("YouTube didn't load. Check your connection."));
    return () => {
      gone = true;
      player.current?.destroy();
      player.current = null;
      host.replaceChildren();
    };
  }, [videoId, startAt, autoPlay, ytBuilt]);

  // Opened by a click with "full screen on play" on: go full screen at once, while the click still counts (browsers
  // allow it only straight after one).
  useEffect(() => {
    if (autoPlay && startRef.current?.fullscreen) goFull();
  }, [autoPlay, videoId]);

  // Follow the playhead. Past a part's end the video plays on: buttons offer where to go (or, with Loop the part on, it goes
  // round the part again).
  useEffect(() => {
    if (!ready) return;
    let prev = player.current?.getCurrentTime() ?? 0;
    // A stretch of steady playing, to check the video really moves at the speed the player reports.
    let span = { t: prev, at: performance.now(), rate: 0 };
    const id = window.setInterval(() => {
      const p = player.current;
      if (!p) return;
      const now = p.getCurrentTime();
      const at = performance.now();
      const said = p.getPlaybackRate();
      if (p.getPlayerState() !== PLAYING || said !== span.rate || now < prev || now - prev > 3)
        span = { t: now, at, rate: said };
      else if (at - span.at >= 2000) {
        if (rateIsOff(now - span.t, at - span.at, said) && kicks.current < 5) {
          kicks.current++;
          forceRate(p, rateRef.current);
        }
        span = { t: now, at, rate: said };
      }
      if (p.getPlayerState() === PLAYING) {
        const done = crossedPart(partsRef.current, prev, now);
        if (done >= 0) {
          if (loopRef.current) p.seekTo(partsRef.current[done].from, true);
          else {
            setReached(done);
            window.clearTimeout(timer.current);
            setAwake(false);
          }
        }
      }
      prev = now;
      setTime(now);
      setLoaded(p.getVideoLoadedFraction());
      const real = p.getPlaybackRate();
      setRateState(real);
      if (
        p.getPlayerState() === PLAYING &&
        real !== rateRef.current &&
        (p.getAvailablePlaybackRates?.() ?? []).includes(rateRef.current)
      )
        p.setPlaybackRate(rateRef.current);
      const d = p.getDuration();
      if (d > 0) setDuration(d);
    }, 200);
    return () => window.clearInterval(id);
  }, [ready]);

  // The end-of-part buttons go away by themselves after a while. The wait stops while the video is paused or the
  // settings menu covers them; the bar on them (an animation of the same length) stops with it.
  const partOverRuns = playing && !menu;
  const partOver = useRef<{ part: number | null; left: number }>({ part: null, left: PART_OVER_MS });
  useEffect(() => {
    if (partOver.current.part !== reached) partOver.current = { part: reached, left: PART_OVER_MS };
    if (reached === null || !partOverRuns) return;
    const from = performance.now();
    const t = window.setTimeout(() => setReached(null), partOver.current.left);
    return () => {
      window.clearTimeout(t);
      partOver.current.left = Math.max(0, partOver.current.left - (performance.now() - from));
    };
  }, [reached, partOverRuns]);

  // Captions on now, and asked for again a moment later: YouTube can drop the first request (seen when it came
  // while the Study style dialog was closing), and asking again while they show changes nothing.
  const captionsOnSoon = (p: YTPlayer) => {
    showCaptions(p, sizeRef.current);
    for (const ms of [1000, 2500])
      window.setTimeout(() => {
        if (player.current === p && captionsRef.current) showCaptions(p, sizeRef.current);
      }, ms);
  };

  // New defaults (changed in Settings while this video is open) reach it at once.
  const dRate = defaults?.rate;
  const dSize = defaults?.captionSize;
  const dCaptions = defaults?.captions;
  const seen = useRef({ dRate, dSize, dCaptions });
  useEffect(() => {
    const was = seen.current;
    seen.current = { dRate, dSize, dCaptions };
    const p = player.current;
    if (!ready || !p) return;
    if (dRate !== undefined && dRate !== was.dRate) {
      rateRef.current = dRate;
      p.setPlaybackRate(dRate);
    }
    if (dSize !== undefined && dSize !== was.dSize) {
      sizeRef.current = dSize;
      setCaptionSizeState(dSize);
      if (captionsRef.current) p.setOption?.("captions", "fontSize", dSize);
    }
    if (dCaptions !== undefined && dCaptions !== was.dCaptions) {
      if (dCaptions) captionsOnSoon(p);
      else p.unloadModule?.("captions");
      setCaptions(dCaptions);
    }
  }, [ready, dRate, dSize, dCaptions]);

  // Fullscreen is the whole player, so Orbit's controls stay on top.
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === shell.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  // Controls hide 2.5 s after the mouse rests while it plays.
  const timer = useRef<number | undefined>(undefined);
  const wake = useCallback(() => {
    setAwake(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAwake(false), 2500);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Opened by a click: take the keys at once (Space plays, arrows move), without scrolling the page.
  useEffect(() => {
    if (autoPlay) shell.current?.focus({ preventScroll: true });
  }, [autoPlay]);
  const showControls = !started || !playing || awake || menu || drag !== null;

  const say = (text: string) => setFlash({ key: Date.now(), text });

  // ---- actions
  const play = () => {
    const p = player.current;
    if (!p) return;
    if (!started && startRef.current?.fullscreen) goFull();
    if (ended) p.seekTo(startAt, true);
    p.playVideo();
  };
  const toggle = () => (playing ? player.current?.pauseVideo() : play());
  const seek = (sec: number, final = true) => {
    const p = player.current;
    if (!p || !(duration > 0)) return;
    const s = Math.min(duration - 0.5, Math.max(0, sec));
    p.seekTo(s, final);
    setTime(s);
    setReached(null);
  };
  const skip = (by: number) => {
    seek(time + by);
    say(by > 0 ? `+${by} s` : `${by} s`);
  };
  const named = (i: number) => {
    const { n, of } = partNumber(parts, i);
    return partLabel(parts[i], n, of);
  };
  /** "Part 2", "Optional part", "The part". */
  const short = (i: number) => named(i).split(" · ")[0];
  /** Part i from its start, playing. */
  const goPart = (i: number) => {
    const p = parts[i];
    if (!p) return;
    seek(p.from);
    player.current?.playVideo();
    say(short(i));
  };
  // the part the playhead is in (or the one whose end it just passed), else the next one, else the first
  const atPart = partAt(parts, time, duration);
  const currentPart = atPart >= 0 ? atPart : (reached ?? Math.max(0, nextPart(parts, time)));
  const replayPart = () => parts.length && goPart(currentPart);
  const next = nextPart(parts, time);
  const prev = prevPart(parts, time, duration);
  const after = reached !== null && parts[reached] ? afterPart(parts, reached, duration) : null;
  /** A click on an end-of-part button: the button goes away with it, so the player takes the keys. */
  const leavePart = (i: number) => {
    goPart(i);
    shell.current?.focus({ preventScroll: true });
  };
  const setVolume = (v: number) => {
    const p = player.current;
    const n = Math.round(Math.min(100, Math.max(0, v)));
    remembered.volume = n;
    setVolumeState(n);
    p?.setVolume(n);
    const m = n === 0;
    remembered.muted = m;
    setMuted(m);
    if (m) p?.mute();
    else p?.unMute();
  };
  const toggleMute = () => {
    const p = player.current;
    if (muted || volume === 0) {
      if (volume === 0) setVolume(50);
      else {
        p?.unMute();
        remembered.muted = false;
        setMuted(false);
      }
    } else {
      p?.mute();
      remembered.muted = true;
      setMuted(true);
    }
  };
  const setRate = (r: number) => {
    rateRef.current = r;
    player.current?.setPlaybackRate(r);
    say(rateLabel(r));
  };
  const captionsOn = () => {
    const p = player.current;
    if (!p) return;
    captionsOnSoon(p);
    setCaptions(true);
  };
  const toggleCaptions = () => {
    if (!player.current) return;
    if (captions) {
      player.current.unloadModule?.("captions");
      setCaptions(false);
    } else captionsOn();
    say(captions ? "Captions off" : "Captions on");
  };
  // Picking a size turns captions on too. (YouTube's caption options aren't an official part of its API: on a
  // video without captions, or if YouTube changes them, nothing happens.)
  const setCaptionSize = (n: number) => {
    sizeRef.current = n;
    setCaptionSizeState(n);
    if (!captions) captionsOn();
    else player.current?.setOption?.("captions", "fontSize", n);
    say(captionLabel(n));
  };
  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else goFull();
  };
  // Quality: YouTube's own controls in front. The first time for this video the player is built again with them on,
  // carrying on from the same time (playing if it was).
  const openQuality = () => {
    setMenu(false);
    if (!ytBuilt) {
      const p = player.current;
      resume.current = { at: p?.getCurrentTime() ?? time, play: playing };
      setYtFor(videoId);
    }
    setYtOn(true);
  };
  const closeQuality = () => {
    setYtOn(false);
    shell.current?.focus({ preventScroll: true });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (yt) {
      if (e.key === "Escape") closeQuality();
      return;
    }
    if ((e.target as Element).closest?.("[data-own-keys]")) return;
    const k = e.key;
    if (e.shiftKey && (k === "N" || k === "P")) {
      e.preventDefault();
      e.stopPropagation();
      const i = k === "N" ? next : prev;
      if (i >= 0) goPart(i);
      else say(k === "N" ? "No part after this" : "No part before this");
      wake();
      return;
    }
    const run: Record<string, () => void> = {
      " ": toggle,
      k: toggle,
      j: () => skip(-10),
      l: () => skip(10),
      ArrowLeft: () => skip(-5),
      ArrowRight: () => skip(5),
      ArrowUp: () => {
        setVolume((muted ? 0 : volume) + 5);
        say(`Volume ${Math.min(100, (muted ? 0 : volume) + 5)}%`);
      },
      ArrowDown: () => {
        setVolume((muted ? 0 : volume) - 5);
        say(`Volume ${Math.max(0, (muted ? 0 : volume) - 5)}%`);
      },
      m: toggleMute,
      f: toggleFull,
      c: toggleCaptions,
      p: replayPart,
      "+": () => setCaptionSize(stepCaption(captionSize, 1)),
      "=": () => setCaptionSize(stepCaption(captionSize, 1)),
      "-": () => setCaptionSize(stepCaption(captionSize, -1)),
      "<": () => setRate(stepRate(rates, rate, -1)),
      ">": () => setRate(stepRate(rates, rate, 1)),
      Escape: () => setMenu(false),
    };
    if ((k === " " || k === "Enter") && (e.target as Element).closest?.("button, a, input")) return;
    const go = run[k.length === 1 ? k.toLowerCase() : k];
    if (/^[0-9]$/.test(k)) {
      e.preventDefault();
      e.stopPropagation();
      seek((Number(k) / 10) * duration);
      return;
    }
    if (!go || !ready) return;
    e.preventDefault();
    e.stopPropagation();
    go();
    wake();
  };

  // A jump asked for from outside (the list of parts beside the player).
  const goKey = goTo?.key;
  useEffect(() => {
    if (goTo && ready) goPart(goTo.part);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goKey, ready]);

  // ---- the progress bar
  const track = useRef<HTMLDivElement>(null);
  const fractionAt = (clientX: number) => {
    const r = track.current?.getBoundingClientRect();
    return r && r.width > 0 ? Math.min(1, Math.max(0, (clientX - r.left) / r.width)) : 0;
  };
  const shown = drag !== null ? drag * duration : time;
  const frac = (sec: number) => (duration > 0 ? Math.min(1, Math.max(0, sec / duration)) : 0);
  const hoverTime = hover !== null ? hover * duration : null;
  const hoverPart = hoverTime !== null ? partAt(parts, hoverTime, duration) : -1;
  const shownPart = partAt(parts, shown, duration);
  const VolIcon = muted || volume === 0 ? IconVolumeMute : volume < 50 ? IconVolumeLow : IconVolume;
  const cur = parts[currentPart];
  const inCur = atPart >= 0 || reached !== null; // in the part shown, or it has just ended: not the next one

  // A press on any control only does its job: the focus never moves to it, it stays on (or comes to) the player, so
  // the keys always reach the video. Otherwise Space would press the clicked button again. Tab still reaches the
  // controls, and a click outside the player takes the focus away as usual. The speed slider is the browser's own and
  // needs the press to be dragged, so there the player takes the focus back when it's let go.
  const holdFocus = (e: React.MouseEvent) => {
    if (yt) return;
    const take = () => {
      if (document.activeElement !== shell.current)
        shell.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    };
    if (e.target instanceof HTMLInputElement) return window.addEventListener("mouseup", take, { once: true });
    e.preventDefault();
    take();
  };

  return (
    <div
      ref={shell}
      tabIndex={0}
      role="region"
      aria-label="Video player. Space plays or pauses, arrow keys move 5 seconds, Shift+N goes to the next part."
      onKeyDown={onKey}
      onMouseDown={holdFocus}
      onPointerMove={wake}
      onPointerLeave={() => playing && setAwake(false)}
      className={cx(
        "group/player relative isolate aspect-video w-full overflow-hidden bg-code-bg text-cream outline-none select-none focus-visible:outline-none",
        full ? "rounded-none" : "rounded-[14px]",
        !showControls && !yt && "cursor-none",
        className,
      )}
    >
      {/* YouTube's frame. Unless captions are on and it has played a few seconds without a stop (`clear`), it is
          twice as tall and centred: the picture keeps its size and place, and what YouTube draws at the frame's
          edges (title, logo, share, "More videos") is cut off. With YouTube's controls in front (Quality) it's
          whole and on top. */}
      <div
        ref={box}
        className={cx(
          "absolute inset-x-0 [&>iframe]:size-full",
          yt ? "inset-y-0 z-40" : "pointer-events-none",
          !yt && (clear && captions ? "inset-y-0" : "-top-1/2 h-[200%]"),
        )}
      />

      {/* YouTube's controls are in front: say where the quality is, and the way back. */}
      {yt && (
        <div className="absolute top-2 left-1/2 z-50 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-2 rounded-[14px] bg-wood-dark py-1.5 pr-1.5 pl-3.5 text-sm font-medium text-cream">
          <span className="min-w-0 truncate">{txt("Pick the quality in YouTube's settings (its gear)")}</span>
          <Chip onClick={closeQuality} icon={<IconCheck />} tone="hi">
            Back to Orbit's player
          </Chip>
        </div>
      )}

      {/* Catches clicks on the picture: one plays or pauses, two go fullscreen. */}
      <div
        className="absolute inset-0 z-10"
        onClick={() => {
          if (menu) return setMenu(false);
          if (ready && !failed) toggle();
        }}
        onDoubleClick={toggleFull}
      />

      {/* Before the first play: Orbit's own cover (the thumbnail), never YouTube's title page. */}
      {!started && !failed && (
        <div
          className="pointer-events-none absolute inset-0 z-10 bg-code-bg bg-cover bg-center"
          style={{ backgroundImage: `url(https://i.ytimg.com/vi/${videoId}/hqdefault.jpg)` }}
        >
          <div className="size-full bg-code-bg/45" />
        </div>
      )}

      {/* At the end: Orbit's own card, so YouTube's suggested videos never show. */}
      {ended && !failed && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-code-bg p-4 text-cream">
          <div className="grid justify-items-center gap-3 text-center">
            <span className="text-base font-semibold">{txt("That's the end of the video.")}</span>
            <Chip onClick={() => goPart(0)} icon={<IconRefresh />} tone="hi">
              {parts.length ? "Watch from the first part" : "Watch again"}
            </Chip>
          </div>
        </div>
      )}

      {/* The title, over the top while the controls show. */}
      {title && !failed && !ended && (
        <div
          className={cx(
            "pointer-events-none absolute inset-x-0 top-0 z-20 bg-wood-dark px-3.5 py-2.5 text-cream transition-opacity duration-200",
            showControls ? "opacity-100" : "opacity-0",
          )}
        >
          <span className="line-clamp-1 text-sm leading-snug font-semibold sm:line-clamp-2 sm:text-base">
            {txt(title)}
          </span>
        </div>
      )}

      {/* Centre: loading, the big play button, or a flash of what a key did. */}
      <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
        {failed || ended ? null : !ready || state === BUFFERING ? (
          <Spinner label="Loading the video" />
        ) : !started && !playing ? (
          <button
            type="button"
            onClick={play}
            aria-label="Play"
            className="pointer-events-auto grid size-[64px] cursor-pointer place-items-center rounded-full bg-cream text-code-bg transition-transform duration-150 hover:scale-105 focus-visible:scale-105 focus-visible:outline-none [&_svg]:size-7"
          >
            <IconPlay className="translate-x-0.5" />
          </button>
        ) : null}
      </div>
      {flash && (
        <div
          key={flash.key}
          className="vc-anim pointer-events-none absolute top-[14%] left-1/2 z-30 -translate-x-1/2 animate-[vc-flash_900ms_ease-out_forwards] rounded-[11px] bg-wood-dark px-3.5 py-1.5 text-sm font-semibold text-cream tabular-nums"
          onAnimationEnd={() => setFlash(null)}
        >
          {txt(flash.text)}
        </div>
      )}

      {/* A part is over: the video plays on; this offers where to go without waking the player controls. */}
      {reached !== null && after && !ended && !failed && !yt && (
        <div
          key={reached}
          onPointerMove={(e) => e.stopPropagation()}
          className={cx(
            "vc-anim pointer-events-none absolute right-3 left-3 z-[45] grid animate-[vc-part-over_200ms_ease-out] justify-items-end gap-2 transition-[bottom] duration-200",
            showControls ? "bottom-[84px] sm:bottom-[76px]" : "bottom-3 sm:bottom-4",
            menu && "invisible",
          )}
        >
          <div
            role="status"
            className="pointer-events-auto relative flex max-w-full items-center gap-2 overflow-hidden rounded-[12px] bg-wood-dark py-1.5 pr-1.5 pl-3 text-sm font-semibold text-cream"
          >
            <span className="min-w-0 truncate">
              {txt(
                after.now >= 0
                  ? `${short(reached)} is over. Now: ${short(after.now).toLowerCase()}`
                  : after.main >= 0 || after.optional >= 0
                    ? `${short(reached)} is over`
                    : `${short(reached)} is over. That was the last one.`,
              )}
            </span>
            <button
              type="button"
              aria-label="Close"
              onClick={() => {
                setReached(null);
                shell.current?.focus({ preventScroll: true });
              }}
              className="grid size-11 flex-none cursor-pointer place-items-center rounded-[9px] text-cream/85 transition-colors hover:bg-cream/15 hover:text-cream focus-visible:bg-cream/15 focus-visible:text-cream focus-visible:outline-none sm:size-7 [&_svg]:size-4"
            >
              <IconX />
            </button>
            <span
              aria-hidden="true"
              className="vc-anim absolute inset-x-0 bottom-0 h-[3px] origin-left bg-glow"
              style={{
                animation: `vc-run-out ${PART_OVER_MS}ms linear forwards`,
                animationPlayState: partOverRuns ? "running" : "paused",
              }}
            />
          </div>
          <div className="pointer-events-auto flex max-w-full flex-wrap justify-end gap-2">
            {after.prev >= 0 && (
              <PartButton onClick={() => leavePart(after.prev)} icon={<IconSkipBack />} title={named(after.prev)}>
                Previous
              </PartButton>
            )}
            <PartButton onClick={() => leavePart(reached)} icon={<IconRefresh />} title={named(reached)}>
              Replay
            </PartButton>
            {after.optional >= 0 && (
              <PartButton
                onClick={() => leavePart(after.optional)}
                icon={<IconSkip />}
                title={named(after.optional)}
                tone="pink"
              >
                Optional
              </PartButton>
            )}
            {after.main >= 0 && (
              <PartButton onClick={() => leavePart(after.main)} icon={<IconSkip />} title={named(after.main)} tone="hi">
                {`Next: ${short(after.main)}`}
              </PartButton>
            )}
          </div>
        </div>
      )}

      {failed && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-code-bg p-5 text-center text-cream">
          <div className="grid justify-items-center gap-3">
            <span className="text-base font-semibold">{txt(failed)}</span>
            <a
              href={linkAt(url, startAt)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[11px] bg-cream px-4 py-2 text-sm font-semibold text-book-ink no-underline transition-colors hover:bg-glow focus-visible:bg-glow focus-visible:outline-none sm:min-h-9"
            >
              {txt("Watch it on YouTube")} <IconExternal className="size-4" />
            </a>
          </div>
        </div>
      )}

      {/* The controls. */}
      <div
        className={cx(
          "absolute inset-x-0 bottom-0 z-40 bg-wood-dark px-2 pt-1.5 pb-1.5 text-cream transition-opacity duration-200 sm:px-3 sm:pt-2 sm:pb-2",
          showControls && !failed ? "opacity-100" : "pointer-events-none opacity-0",
          yt && "hidden",
        )}
      >
        {/* Progress bar */}
        <div
          ref={track}
          role="slider"
          tabIndex={-1}
          data-own-keys
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(time)}
          aria-valuetext={playerTime(time)}
          onPointerDown={(e) => {
            if (!(duration > 0)) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const f = fractionAt(e.clientX);
            setDrag(f);
            seek(f * duration, false);
          }}
          onPointerMove={(e) => {
            const f = fractionAt(e.clientX);
            setHover(f);
            if (drag !== null) {
              setDrag(f);
              seek(f * duration, false);
            }
          }}
          onPointerUp={(e) => {
            if (drag !== null) seek(fractionAt(e.clientX) * duration, true);
            setDrag(null);
          }}
          onPointerLeave={() => drag === null && setHover(null)}
          className="group/bar relative flex h-6 cursor-pointer items-center sm:h-5"
        >
          <div
            className={cx(
              "relative w-full rounded-full bg-cream/25 transition-[height] duration-150",
              drag !== null ? "h-[7px]" : "h-1.5 group-hover/bar:h-[7px] sm:h-1",
            )}
          >
            <span
              className="absolute inset-y-0 left-0 rounded-full bg-cream/35"
              style={{ width: `${loaded * 100}%` }}
            />
            {duration > 0 && (
              <>
                <span
                  className="absolute inset-y-0 left-0 rounded-full bg-glow"
                  style={{ width: `${frac(shown) * 100}%` }}
                />
                {parts.map((p, i) => {
                  const a = frac(p.from);
                  const b = Math.max(a, frac(partEnd(p, duration)));
                  const played = Math.min(b, Math.max(a, frac(shown)));
                  return (
                    <span key={i}>
                      <span
                        className={cx("absolute inset-y-0", p.optional ? "bg-pink/45" : "bg-glow/45")}
                        style={{ left: `${a * 100}%`, width: `${(b - a) * 100}%` }}
                      />
                      <span
                        className={cx("absolute inset-y-0", p.optional ? "bg-pink" : "bg-glow")}
                        style={{ left: `${a * 100}%`, width: `${(played - a) * 100}%` }}
                      />
                      {[a, b].map((x, j) => (
                        <span
                          key={j}
                          className={cx(
                            "absolute -top-[3px] -bottom-[3px] w-[3px] -translate-x-1/2 rounded-full",
                            p.optional ? "bg-pink" : "bg-glow",
                          )}
                          style={{ left: `${x * 100}%` }}
                        />
                      ))}
                    </span>
                  );
                })}
              </>
            )}
          </div>
          {duration > 0 && (
            <span
              className={cx(
                "pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-150",
                shownPart >= 0 ? (parts[shownPart].optional ? "bg-pink" : "bg-glow") : "bg-glow",
                drag !== null ? "scale-100" : "scale-0 group-hover/bar:scale-100",
              )}
              style={{ left: `${frac(shown) * 100}%` }}
            />
          )}
          {hoverTime !== null && duration > 0 && (
            <span
              className="pointer-events-none absolute bottom-7 -translate-x-1/2 rounded-[8px] bg-wood-dark px-2 py-1 text-sm font-semibold whitespace-nowrap text-cream tabular-nums opacity-0 group-hover/bar:opacity-100 sm:bottom-6"
              style={{ left: `clamp(3rem, ${hover! * 100}%, calc(100% - 3rem))` }}
            >
              {playerTime(hoverTime)}
              {hoverPart >= 0 && (
                <span className={cx("ml-1.5", parts[hoverPart].optional ? "text-pink" : "text-glow")}>
                  {txt(short(hoverPart))}
                </span>
              )}
            </span>
          )}
        </div>

        {/* Buttons */}
        <div className="flex items-center gap-0.5">
          <Ctl label={playing ? "Pause (K)" : "Play (K)"} onClick={toggle}>
            {playing ? <IconPauseFill /> : <IconPlay />}
          </Ctl>
          <span className="hidden sm:contents">
            <Ctl label="Back 10 seconds (J)" onClick={() => skip(-10)}>
              <IconBack10 />
            </Ctl>
            <Ctl label="Forward 10 seconds (L)" onClick={() => skip(10)}>
              <IconForward10 />
            </Ctl>
            {parts.length > 1 && (
              <>
                <Ctl
                  label={prev >= 0 ? `Previous part: ${named(prev)} (Shift+P)` : "No part before this"}
                  onClick={() => prev >= 0 && goPart(prev)}
                  disabled={prev < 0}
                >
                  <IconSkipBack />
                </Ctl>
                <Ctl
                  label={next >= 0 ? `Next part: ${named(next)} (Shift+N)` : "No part after this"}
                  onClick={() => next >= 0 && goPart(next)}
                  disabled={next < 0}
                >
                  <IconSkip />
                </Ctl>
              </>
            )}
          </span>

          <div className="group/vol flex items-center">
            <Ctl label={muted ? "Unmute (M)" : "Mute (M)"} onClick={toggleMute}>
              <VolIcon />
            </Ctl>
            <span className="hidden sm:contents">
              <VolumeSlider value={muted ? 0 : volume} onChange={setVolume} />
            </span>
          </div>

          <span className="ml-1 shrink-0 text-sm font-medium whitespace-nowrap text-cream tabular-nums sm:ml-1.5">
            {playerTime(shown)} <span className="text-cream/75">/ {playerTime(duration)}</span>
          </span>

          {cur && (
            <button
              type="button"
              onClick={replayPart}
              title={`${inCur ? "Back to the start of" : "Go to"} ${named(currentPart)} (P)`}
              className={cx(
                "ml-2 hidden min-w-0 cursor-pointer items-center gap-1.5 rounded-[9px] px-2.5 py-1 text-sm font-semibold whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none min-[560px]:inline-flex",
                cur.optional
                  ? "bg-cream/15 text-cream hover:bg-cream/25 focus-visible:bg-cream/25"
                  : "bg-glow/20 text-glow hover:bg-glow/30 focus-visible:bg-glow/30",
              )}
            >
              <span className={cx("size-2 shrink-0 rounded-full", cur.optional ? "bg-pink" : "bg-glow")} />
              <span className="truncate">{txt(inCur ? named(currentPart) : `Next: ${named(currentPart)}`)}</span>
            </button>
          )}

          <span className="ml-auto flex items-center gap-0.5">
            <Ctl
              label={captions ? "Captions are on: turn off (C)" : "Captions are off: turn on (C)"}
              onClick={toggleCaptions}
              pressed={captions}
            >
              <IconCaptions filled={captions} />
            </Ctl>
            <div className="relative">
              <Ctl label="Settings: caption size, speed, loop, quality" onClick={() => setMenu(!menu)} on={menu}>
                <IconSettings className={cx("transition-transform duration-200", menu && "rotate-45")} />
              </Ctl>
              {rate !== 1 && (
                <span className="pointer-events-none absolute -top-0.5 -right-0.5 rounded-[6px] bg-glow px-1 text-sm leading-[1.35] font-semibold text-book-ink">
                  {`${rate}×`}
                </span>
              )}
              {menu && (
                <div
                  data-own-keys
                  className="absolute right-0 bottom-12 z-50 grid w-[min(256px,calc(100vw-2rem))] gap-1 rounded-[14px] bg-wood-dark p-2 text-sm text-cream sm:bottom-11"
                >
                  <div className="grid gap-1 sm:hidden">
                    <div className="grid grid-cols-2 gap-1">
                      <MenuRow icon={<IconBack10 />} onClick={() => skip(-10)}>
                        Back 10 s
                      </MenuRow>
                      <MenuRow icon={<IconForward10 />} onClick={() => skip(10)}>
                        Forward 10 s
                      </MenuRow>
                    </div>
                    {parts.length > 1 && (
                      <div className="grid grid-cols-2 gap-1">
                        <MenuRow icon={<IconSkipBack />} onClick={() => prev >= 0 && goPart(prev)}>
                          Previous
                        </MenuRow>
                        <MenuRow icon={<IconSkip />} onClick={() => next >= 0 && goPart(next)}>
                          Next
                        </MenuRow>
                      </div>
                    )}
                    <a
                      href={linkAt(url, time > 1 ? Math.floor(time) : startAt)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => player.current?.pauseVideo()}
                      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left font-medium text-cream no-underline transition-colors hover:bg-cream/15 focus-visible:bg-cream/15 focus-visible:outline-none [&>svg]:size-4"
                    >
                      <IconExternal />
                      <span className="flex-1">{txt("Open on YouTube")}</span>
                    </a>
                  </div>
                  {parts.length > 0 && (
                    <MenuRow
                      icon={<IconRepeat />}
                      onClick={() => {
                        setLoop(!loop);
                        say(loop ? "Loop off" : "Looping each part");
                      }}
                      end={<Toggle on={loop} />}
                    >
                      Loop the part
                    </MenuRow>
                  )}
                  <MenuHead>Caption size</MenuHead>
                  <div className="grid grid-cols-5 gap-1">
                    {CAPTION_SIZES.map((c) => (
                      <button
                        key={c.size}
                        type="button"
                        aria-label={`Caption size: ${c.label}`}
                        onClick={() => setCaptionSize(c.size)}
                        className={cx(
                          "grid min-h-11 cursor-pointer place-items-center rounded-[9px] text-sm leading-none font-semibold tabular-nums transition-colors focus-visible:outline-none sm:min-h-8",
                          captions && c.size === captionSize
                            ? "bg-glow text-book-ink"
                            : "text-cream/90 hover:bg-cream/15 focus-visible:bg-cream/15",
                          !captions && c.size === captionSize && "bg-cream/20 text-cream",
                        )}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <MenuHead>Speed</MenuHead>
                  <SpeedSlider value={rate} onChange={setRate} available={rates} />
                  <MenuRow
                    icon={<IconQuality />}
                    onClick={openQuality}
                    end={<span className="text-sm text-cream/75">{txt("in YouTube's menu")}</span>}
                  >
                    Quality
                  </MenuRow>
                </div>
              )}
            </div>
            <a
              href={linkAt(url, time > 1 ? Math.floor(time) : startAt)}
              target="_blank"
              rel="noopener noreferrer"
              title="Open on YouTube, at this time"
              aria-label="Open on YouTube, at this time"
              onClick={() => player.current?.pauseVideo()}
              className={cx(CTL, "hidden sm:grid")}
            >
              <IconExternal />
            </a>
            <Ctl label={full ? "Exit fullscreen (F)" : "Fullscreen (F)"} onClick={toggleFull}>
              {full ? <IconFullscreenExit /> : <IconFullscreen />}
            </Ctl>
          </span>
        </div>
      </div>
    </div>
  );
}

/** The speed in the player's menu: a slider from 0.25× to 2× in steps of 0.25 (lib/video.ts SPEED). A speed the
 *  video doesn't offer snaps to the nearest one it does. */
function SpeedSlider({
  value,
  onChange,
  available,
}: {
  value: number;
  onChange: (v: number) => void;
  available: readonly number[];
}) {
  const nearest = (v: number) =>
    available.length ? available.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) : v;
  return (
    <div className="flex items-center gap-2.5 px-2.5 pb-1">
      <input
        type="range"
        aria-label="Speed"
        min={SPEED.min}
        max={SPEED.max}
        step={SPEED.step}
        value={value}
        onChange={(e) => onChange(nearest(Number(e.target.value)))}
        className="h-2 min-w-0 flex-1 cursor-pointer accent-glow focus:outline-none focus-visible:outline-none"
      />
      <span className="w-[3.6em] text-right text-sm font-semibold tabular-nums">{rateLabel(value)}</span>
    </div>
  );
}

const CTL =
  "grid size-11 flex-none cursor-pointer place-items-center rounded-[10px] text-cream transition-colors hover:bg-cream/15 focus-visible:bg-cream/15 focus-visible:outline-none sm:size-9 [&_svg]:size-[21px]";

/** A round control on the player's bar; its label shows on hover and is read aloud. */
function Ctl({
  label,
  onClick,
  on,
  pressed,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  on?: boolean; // an open menu's button
  pressed?: boolean; // a switch that is on: a bar under it in the highlight colour, like YouTube's red one
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      className={cx(CTL, "relative", on && "bg-cream/20", disabled && "cursor-default opacity-40 hover:bg-transparent")}
    >
      {children}
      {pressed !== undefined && (
        <span
          className={cx(
            "pointer-events-none absolute bottom-[4px] left-1/2 h-[3px] -translate-x-1/2 rounded-full bg-glow transition-[width,opacity] duration-200 sm:bottom-[3px]",
            pressed ? "w-[18px] opacity-100" : "w-0 opacity-0",
          )}
        />
      )}
    </button>
  );
}

/** A button over the picture when a part ends: `hi` yellow (the next main part), `pink` (an optional part), else dark,
 *  so it reads on a white slide too. */
function PartButton({
  onClick,
  icon,
  title,
  tone,
  children,
}: {
  onClick: () => void;
  icon: ReactNode;
  title: string;
  tone?: "hi" | "pink";
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none sm:min-h-9 [&_svg]:size-4",
        tone === "hi"
          ? "bg-glow text-book-ink hover:brightness-95 focus-visible:brightness-95"
          : tone === "pink"
            ? "bg-pink text-white hover:brightness-95 focus-visible:brightness-95 dark:text-book-ink"
            : "bg-wood-dark text-cream hover:brightness-110 focus-visible:brightness-110",
      )}
    >
      {icon}
      {txt(children)}
    </button>
  );
}

/** A pill button on the dark player (the end card, the way back from YouTube's controls): `hi` yellow, else plain. */
function Chip({
  onClick,
  icon,
  tone,
  children,
}: {
  onClick: () => void;
  icon: ReactNode;
  tone?: "hi";
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] px-3.5 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none sm:min-h-9 [&_svg]:size-4",
        tone === "hi"
          ? "bg-glow text-book-ink hover:brightness-95 focus-visible:brightness-95"
          : "bg-cream/15 text-cream hover:bg-cream/25 focus-visible:bg-cream/25",
      )}
    >
      {icon}
      {txt(children)}
    </button>
  );
}

function MenuRow({
  icon,
  onClick,
  end,
  children,
}: {
  icon: ReactNode;
  onClick: () => void;
  end?: ReactNode;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left font-medium text-cream transition-colors hover:bg-cream/15 focus-visible:bg-cream/15 focus-visible:outline-none sm:min-h-9 [&>svg]:size-4"
    >
      {icon}
      <span className="flex-1">{txt(children)}</span>
      {end}
    </button>
  );
}

function MenuHead({ children }: { children: string }) {
  return <span className="px-2.5 pt-1.5 pb-0.5 text-sm font-semibold text-cream/80">{txt(children)}</span>;
}

function Toggle({ on }: { on: boolean }) {
  return (
    <span
      className={cx("relative h-[18px] w-8 flex-none rounded-full transition-colors", on ? "bg-glow" : "bg-cream/30")}
    >
      <span
        className={cx(
          "absolute top-[2px] grid size-[14px] place-items-center rounded-full bg-cream text-book-ink transition-[left] duration-150 [&>svg]:size-2.5",
          on ? "left-[16px]" : "left-[2px]",
        )}
      >
        {on && <IconCheck />}
      </span>
    </span>
  );
}

/** The volume slider: opens beside the speaker on hover or focus. */
function VolumeSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const at = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    return r && r.width > 0 ? ((clientX - r.left) / r.width) * 100 : value;
  };
  return (
    <div
      className={cx(
        "overflow-hidden transition-[width,opacity] duration-200",
        dragging
          ? "w-[76px] opacity-100"
          : "w-0 opacity-0 group-focus-within/vol:w-[76px] group-focus-within/vol:opacity-100 group-hover/vol:w-[76px] group-hover/vol:opacity-100",
      )}
    >
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        data-own-keys
        aria-label="Volume"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          onChange(at(e.clientX));
        }}
        onPointerMove={(e) => dragging && onChange(at(e.clientX))}
        onPointerUp={() => setDragging(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") onChange(value - 5);
          else if (e.key === "ArrowRight" || e.key === "ArrowUp") onChange(value + 5);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
        className="relative mx-2 flex h-8 w-[60px] cursor-pointer items-center outline-none focus-visible:outline-none"
      >
        <span className="h-1 w-full rounded-full bg-cream/25" />
        <span className="absolute left-0 h-1 rounded-full bg-glow" style={{ width: `${value}%` }} />
        <span className="absolute size-3 -translate-x-1/2 rounded-full bg-cream" style={{ left: `${value}%` }} />
      </div>
    </div>
  );
}
