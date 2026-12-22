"use client";

import { useEffect, useRef } from "react";
import { useAtom, useSetAtom } from "jotai";
import type * as THREE from "three";
import { cx } from "@/components/utils";
import { cosmicAtom, cosmicProgressAtom, emitCosmicMoment, useTheme } from "@/lib/global";
import { advance, crossed, rng } from "@/lib/cosmos";
import { cosmicEventById } from "@/components/background/cosmos/events";
import type { Space, Three } from "@/components/background/cosmos/types";

// three.js is fetched the first time an event plays, so pages that never play one don't pay for it
let threeModule: Promise<Three | null> | null = null;
/** null when it couldn't be loaded (offline, server gone); the next event tries again. */
const loadThree = () =>
  (threeModule ??= import("three").catch(() => {
    threeModule = null;
    return null;
  }));

/** Frees everything an event put in its scene. */
function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v && typeof v === "object" && "isTexture" in v) v.dispose();
      // textures handed to a shader as uniforms (a photo, say)
      const uniforms = (mat as THREE.ShaderMaterial).uniforms ?? {};
      for (const u of Object.values(uniforms)) if (u?.value?.isTexture) u.value.dispose();
      mat.dispose();
    }
  });
  scene.clear();
}

/**
 * Top background canvas: sits above the ambient canvas, dedicated to the cosmic events
 * (components/background/cosmos/events/). Each play gets its own three.js (WebGL) canvas and a fresh 3D scene,
 * plus a 2D layer (an offscreen 2D canvas shown as a texture over the 3D scene) for events that draw in 2D.
 * It plays whatever `cosmicAtom` names (`useCosmic().play(id)`), one at a time, and is blank otherwise.
 * /dev/animations drives it with pause, scrub, speed and loop.
 */
export function CosmicCanvas({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [playback, setPlayback] = useAtom(cosmicAtom);
  const setProgress = useSetAtom(cosmicProgressAtom);
  const { isDark } = useTheme();
  const live = useRef({ playback, isDark });
  live.current = { playback, isDark };
  const { id, run } = playback;

  useEffect(() => {
    const box = host.current;
    const event = cosmicEventById(id);
    if (!box || !event) {
      setProgress(0);
      return;
    }
    let stop = () => {};
    let cancelled = false;

    loadThree().then((T) => {
      if (cancelled) return;
      if (!T) {
        // decoration only: skip the event quietly
        setPlayback((q) => (q.run === run ? { ...q, id: null } : q));
        return;
      }
      // each play gets its own canvas: a browser holds on to a full-screen 3D canvas's graphics memory for as long as
      // the canvas exists, even when nothing is drawn on it
      const canvas = document.createElement("canvas");
      canvas.className = "block size-full";
      let gl: THREE.WebGLRenderer;
      try {
        gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
      } catch {
        // no WebGL here: skip the event quietly
        setPlayback((q) => (q.run === run ? { ...q, id: null } : q));
        return;
      }
      gl.setClearColor(0x000000, 0);
      gl.autoClear = false;
      box.append(canvas);

      // 3D: a fresh scene and camera for this play
      const space: Space = { THREE: T, scene: new T.Scene(), camera: new T.PerspectiveCamera(40, 1, 0.1, 1000) };
      space.camera.position.set(0, 0, 10);
      space.camera.lookAt(0, 0, 0);

      // 2D: an offscreen canvas, shown as a full-screen texture over the 3D scene
      const flat = event.draw
        ? (() => {
            const el = document.createElement("canvas");
            // kept in normal memory: it is copied into a texture every frame, and browsers never return its graphics copy
            const ctx = el.getContext("2d", { willReadFrequently: true })!;
            const material = new T.MeshBasicMaterial({
              transparent: true,
              premultipliedAlpha: true,
              depthTest: false,
              depthWrite: false,
              toneMapped: false,
            });
            const scene = new T.Scene();
            scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
            return { el, ctx, material, scene, camera: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
          })()
        : null;

      let w = 0;
      let h = 0;
      let dpr = 1;
      const resize = () => {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        w = window.innerWidth;
        h = window.innerHeight;
        gl.setPixelRatio(dpr);
        gl.setSize(w, h, false);
        space.camera.aspect = w / h;
        space.camera.updateProjectionMatrix();
        if (flat) {
          flat.el.width = Math.round(w * dpr);
          flat.el.height = Math.round(h * dpr);
          // a texture can't change size once uploaded, so make a new one
          flat.material.map?.dispose();
          const tex = new T.CanvasTexture(flat.el);
          tex.colorSpace = T.SRGBColorSpace;
          // uploaded unpremultiplied: the material's premultipliedAlpha does that once in the shader
          tex.premultiplyAlpha = false;
          tex.generateMipmaps = false;
          tex.minFilter = T.LinearFilter;
          flat.material.map = tex;
          flat.material.needsUpdate = true;
        }
      };
      resize();
      window.addEventListener("resize", resize);

      // the same run always gets the same random numbers, so scrubbing back shows the same frame
      const state = event.setup(rng(run * 9973 + 17), space);
      // its moments, worked out for this play; each one is sent out as playback passes it (not when scrubbed past)
      const moments = (event.moments ?? []).map((m) => ({
        id: m.id,
        at: typeof m.at === "function" ? m.at(state) : m.at,
        about: typeof m.about === "function" ? m.about(state) : m.about,
      }));
      const ats = moments.map((m) => m.at);
      const send = (moment: string, about: string) => emitCosmicMoment({ event: event.id, moment, about, run });
      const pass = (from: number, to: number) => {
        for (const i of crossed(from, to, ats)) send(moments[i].id, moments[i].about);
      };
      send("start", event.name);
      let t = 0;
      let last = performance.now();
      let seekN = live.current.playback.seek?.n ?? 0;
      let reported = 0;
      let raf = 0;

      const frame = (now: number) => {
        const p = live.current.playback;
        // a hidden tab doesn't jump ahead; the first frame's timestamp can be older than `last` (slow setup)
        const dt = Math.max(0, Math.min(100, now - last));
        last = now;
        if (p.seek && p.seek.n !== seekN) {
          seekN = p.seek.n;
          t = p.seek.t;
        } else if (!p.paused) {
          const step = advance(t, dt, event.ms, p.speed, p.loop);
          const wrapped = !step.done && step.t < t;
          if (wrapped) {
            pass(t, 1);
            send("end", event.name);
            send("start", event.name);
            pass(-1, step.t);
          } else pass(t, step.t);
          t = step.t;
          if (step.done) {
            send("end", event.name);
            setProgress(1);
            setPlayback((q) => (q.run === run ? { ...q, id: null } : q));
            return;
          }
        }
        const stage = { w, h, dark: live.current.isDark, sec: (t * event.ms) / 1000 };
        gl.clear();
        if (event.frame) {
          event.frame(t, stage, state, space);
          gl.render(space.scene, space.camera);
        }
        if (flat && event.draw) {
          const { ctx } = flat;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, flat.el.width, flat.el.height);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.save();
          event.draw(ctx, t, stage, state);
          ctx.restore();
          flat.material.map!.needsUpdate = true;
          gl.render(flat.scene, flat.camera);
        }
        if (now - reported > 100) {
          reported = now;
          setProgress(t);
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);

      stop = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", resize);
        disposeScene(space.scene);
        if (flat) {
          disposeScene(flat.scene);
          flat.el.width = flat.el.height = 0;
        }
        // give the graphics memory back now, not whenever the browser next cleans up
        gl.dispose();
        gl.forceContextLoss();
        canvas.width = canvas.height = 1;
        canvas.remove();
      };
    });

    return () => {
      cancelled = true;
      stop();
    };
  }, [id, run, setPlayback, setProgress]);

  return (
    <div
      ref={host}
      data-layer="cosmos"
      aria-hidden="true"
      className={cx("pointer-events-none fixed inset-0 z-0", className)}
    />
  );
}
