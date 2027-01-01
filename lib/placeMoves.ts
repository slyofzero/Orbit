// How Today turns into Left over and Mistakes, and back: the basket on the cloud tips over and its envelopes fly into the
// rack, or its paper balls open into the patches of the quilt; going back, everything hops into its basket again. Only the
// browser's own animations; components/today/PlaceMoves.tsx says when. The parts are found by `data-move` (and the things
// on the cloud by `data-place`), never by their looks.

export type PlaceView = "day" | "left-over" | "mistakes";
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The picture of the view being left, and where its things stood. */
export interface LeftView {
  view: PlaceView;
  copy: HTMLElement;
  restore: (copy: HTMLElement) => void;
  rect: Box;
  baskets: Partial<Record<PlaceView, Box>>;
  spots: Box[];
  colours: string[];
}

const OUT = "cubic-bezier(.2,.75,.25,1)";
const IN = "cubic-bezier(.5,0,.8,.35)";
const WHOLE = 1900; // ms until every move has ended
const WAIT = 1500; // at most this long for the new view's data

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const box = (el: Element): Box => {
  const rect = el.getBoundingClientRect();
  return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
};
const part = (root: ParentNode, name: string) => root.querySelector<HTMLElement>(`[data-move="${name}"]`);
const parts = (root: ParentNode, name: string) => [...root.querySelectorAll<HTMLElement>(`[data-move="${name}"]`)];
const basketOf = (root: ParentNode, view: PlaceView) =>
  root.querySelector<SVGElement>(`[data-move="cloud"] [data-place="${view}"] svg`);
const play = (el: Element | null | undefined, frames: Keyframe[], duration: number, delay = 0, easing = OUT) =>
  el?.animate(frames, { duration, delay, easing, fill: "both" });

/** An element, or what stands in its place when it draws nothing itself. */
const drawn = (el: Element): Element[] =>
  getComputedStyle(el).display === "contents" ? [...el.children].flatMap(drawn) : [el];

const inSight = (at: Box) => at.w > 0 && at.y < window.innerHeight && at.y + at.h > 0;
const spotsOf = (root: HTMLElement, view: PlaceView) =>
  view === "day" ? [] : parts(root, view === "mistakes" ? "patch" : "hole").filter((el) => inSight(box(el)));

const ENVELOPES = ["#f7e3ae", "#a9cfe0", "#fff6e0"];
const envelope = (i: number) =>
  `<svg viewBox="0 0 60 42" width="46"><rect width="60" height="42" rx="3" fill="${ENVELOPES[i % 3]}"/><path d="M2 3L30 24L58 3" fill="none" stroke="#38251f" stroke-opacity=".45" stroke-width="2.5"/><rect x="44" y="27" width="10" height="10" fill="#a63c25"/></svg>`;
const PAPER_BALL = `<svg viewBox="0 0 48 44" width="40"><path d="M4 26L12 8L26 2L40 10L45 26L34 41L14 42Z" fill="#fff6e0"/><path d="M12 8L22 18L14 30M40 10L30 20L36 32M22 18L30 20" fill="none" stroke="#38251f" stroke-opacity=".4" stroke-width="2.5"/></svg>`;
const cloth = (colour: string) =>
  `<div style="width:64px;height:64px;border-radius:6px;background:${colour};box-shadow:inset 0 0 0 3px #fff3dc66"></div>`;

/** Takes the picture, just before the view's own elements go. `restore` puts back what a plain copy forgets. */
export function pictureOf(view: PlaceView, root: HTMLElement, restore: LeftView["restore"]): LeftView {
  const spots = spotsOf(root, view);
  const baskets: LeftView["baskets"] = {};
  for (const place of ["left-over", "mistakes"] as const) {
    const el = basketOf(root, place);
    if (el) baskets[place] = box(el);
  }
  const copy = root.cloneNode(true) as HTMLElement;
  for (const el of copy.querySelectorAll("[id],[name]")) {
    el.removeAttribute("id");
    el.removeAttribute("name");
  }
  return {
    view,
    copy,
    restore,
    rect: box(root),
    baskets,
    spots: spots.map(box),
    colours: spots.map((el) => getComputedStyle(el).backgroundColor),
  };
}

interface Throw {
  html: string;
  from: Box;
  to: Box;
  i: number;
  delay: number;
  duration: number;
  size: [start: number, end: number];
}
/** A thing thrown from one spot to another along an arc, turning as it goes. */
function throwIt(layer: HTMLElement, { html, from, to, i, delay, duration, size }: Throw) {
  const el = document.createElement("div");
  el.style.cssText = "position:absolute;left:0;top:0;will-change:transform";
  el.innerHTML = html;
  layer.append(el);
  const own = el.getBoundingClientRect();
  const ax = from.x + from.w / 2 - own.width / 2 + ((i % 3) - 1) * 9;
  const ay = from.y + from.h * 0.3 - own.height / 2;
  const bx = to.x + to.w / 2 - own.width / 2;
  const by = to.y + to.h / 2 - own.height / 2;
  const lift = Math.min(190, 70 + Math.abs(bx - ax) * 0.16) + (i % 4) * 14;
  const spin = (i % 2 ? 1 : -1) * (150 + (i % 3) * 60);
  const steps = 16;
  const frames = Array.from({ length: steps + 1 }, (_, k): Keyframe => {
    const t = k / steps;
    const x = ax + (bx - ax) * t;
    const y = Math.max(-20, ay + (by - ay) * t - lift * 4 * t * (1 - t));
    return {
      transform: `translate(${x}px,${y}px) rotate(${spin * (1 - t)}deg) scale(${size[0] + (size[1] - size[0]) * t})`,
      opacity: k === 0 || k === steps ? 0 : 1,
    };
  });
  play(el, frames, duration, delay, "cubic-bezier(.35,.1,.45,1)");
}

/** Everything of the left view but its cloud goes: the rack up, the desk or the table down. */
function packUp(copy: HTMLElement) {
  for (const name of ["head", "box", "tools", "pile", "under", "rest", "quilt-head", "note"])
    play(part(copy, name), [{ opacity: 1 }, { opacity: 0 }], 260);
  const still = { opacity: 1, transform: "none" };
  const rack = part(copy, "rack");
  play(rack, [still, { opacity: 0, transform: "translateY(-50px)" }], 260, 130, IN);
  rack
    ?.querySelectorAll("i")
    .forEach((el, i) => play(el, [{ transform: "none" }, { transform: "translateY(-120px)" }], 220, (i % 12) * 12, IN));
  play(part(copy, "desk"), [{ transform: "none" }, { transform: "translateY(90vh)" }], 480, 60, IN);
  play(part(copy, "table"), [{ transform: "none" }, { transform: "translateY(90vh)" }], 500, 100, IN);
  play(part(copy, "quilt"), [still, { opacity: 0, transform: "translateY(60vh)" }], 420, 160, IN);
  parts(copy, "patch").forEach((el, i) =>
    play(el, [still, { opacity: 0, transform: "scale(.2) rotate(50deg)" }], 260, i * 40, IN),
  );
}

const risesFrom = (from: string, fade = true): Keyframe[] => [
  { ...(fade ? { opacity: 0 } : {}), transform: from },
  { ...(fade ? { opacity: 1 } : {}), transform: "none" },
];

/** Day, or the other of the two → Left over or Mistakes. */
function open(
  view: Exclude<PlaceView, "day">,
  root: HTMLElement,
  old: HTMLElement,
  layer: HTMLElement,
  from: LeftView,
) {
  const start = from.baskets[view] ?? { x: window.innerWidth / 4, y: 200, w: 90, h: 70 };
  const spots = spotsOf(root, view);
  const at = spots.map(box);
  const empty = spots.length === 0;

  const basket = basketOf(old, view);
  if (basket && !empty) {
    basket.style.transformOrigin = "80% 100%";
    play(
      basket,
      [
        { transform: "none" },
        { transform: "rotate(-9deg)", offset: 0.25 },
        { transform: "rotate(42deg) translateY(-6px)", offset: 0.7 },
        { transform: "rotate(36deg) translateY(-4px)" },
      ],
      420,
    );
  }
  // everything around the cloud goes first, the cloud with the emptied basket last
  const cloud = part(old, "cloud");
  if (from.view !== "day") packUp(from.copy);
  else if (cloud) {
    for (let el: HTMLElement | null = cloud; el && el !== old; el = el.parentElement)
      for (const other of [...(el.parentElement?.children ?? [])].flatMap(drawn))
        if (other !== el)
          play(
            other,
            [
              { opacity: 1, transform: "none" },
              { opacity: 0, transform: "translateY(-40px)" },
            ],
            260,
            110,
            IN,
          );
  } else play(old, [{ opacity: 1 }, { opacity: 0 }], 260, 110);
  // the cloud stays where it is: what you opened goes from it, and the place you left takes a spot on it
  const swap = empty ? 120 : 620;
  play(cloud, [{ opacity: 1 }, { opacity: 0 }], 260, swap + 120, "linear");
  play(part(root, "cloud"), [{ opacity: 0 }, { opacity: 1 }], 240, swap, "linear");
  play(part(root, "head"), risesFrom("translateY(18px)"), 450, 640);

  const thrown = empty ? 0 : Math.min(14, Math.max(spots.length, 6));
  if (view === "left-over") {
    play(part(root, "box"), risesFrom("translateY(60px)"), 500, 420);
    play(part(root, "rack"), risesFrom("translateY(-46px)"), 520, 350);
    play(part(root, "desk"), risesFrom("translateY(75vh)", false), 620, 420);
    spots.forEach((hole, i) =>
      hole
        .querySelectorAll("i")
        .forEach((el, j) =>
          play(
            el,
            [{ transform: "translateY(90px)" }, { transform: "translateY(-10px)", offset: 0.7 }, { transform: "none" }],
            300,
            860 + i * 45 + j * 12,
          ),
        ),
    );
    parts(root, "card")
      .slice(0, 8)
      .forEach((card, i) =>
        play(card, risesFrom(`translate(${-60 + i * 12}px,-90px) rotate(${i % 2 ? 9 : -9}deg)`), 420, 900 + i * 70),
      );
    for (let i = 0; i < thrown; i++)
      throwIt(layer, {
        html: envelope(i),
        from: start,
        to: at[i % at.length],
        i,
        delay: 190 + i * 45,
        duration: 640,
        size: [0.7, 0.8],
      });
    return;
  }
  for (const name of ["table", "quilt-head", "quilt"])
    play(part(root, name), risesFrom("translateY(85vh)", false), 640, 300);
  play(part(root, "tools"), risesFrom("translateY(40px)"), 420, 760);
  play(part(root, "pile"), risesFrom("translateX(70px)"), 480, 720);
  play(part(root, "under"), [{ opacity: 0 }, { opacity: 1 }], 350, 1150);
  for (const name of ["rest", "note"]) play(part(root, name), risesFrom("translateY(40px)"), 450, 1000);
  // each ball of paper opens into the patch it lands on
  spots.forEach((patch, i) =>
    play(
      patch,
      [
        { opacity: 0, transform: "scale(.16) rotate(-50deg)", borderRadius: "50%" },
        { opacity: 1, transform: "scale(.3) rotate(-34deg)", borderRadius: "46%", offset: 0.15 },
        { opacity: 1, transform: "scale(1.04) rotate(1deg)", borderRadius: "8px", offset: 0.75 },
        { opacity: 1, transform: "none", borderRadius: "0" },
      ],
      480,
      740 + i * 75,
    ),
  );
  for (let i = 0; i < thrown; i++)
    throwIt(layer, {
      html: PAPER_BALL,
      from: start,
      to: at[i % at.length],
      i,
      delay: 190 + (i % spots.length) * 75 + (i >= spots.length ? 60 : 0),
      duration: 600,
      size: [0.75, 1],
    });
}

/** Back to the day: everything hops into its basket again. */
function close(root: HTMLElement, layer: HTMLElement, from: LeftView) {
  packUp(from.copy);
  play(part(from.copy, "cloud"), [{ opacity: 1 }, { opacity: 0 }], 300, 380, "linear");
  play(root, [{ opacity: 0 }, { opacity: 1 }], 380, 240);
  const basket = basketOf(root, from.view);
  const thrown = from.spots.length ? Math.min(12, Math.max(6, from.spots.length)) : 0;
  if (!basket || !thrown) return;
  const rect = box(basket);
  const to = { ...rect, y: rect.y - rect.h * 0.15 };
  for (let i = 0; i < thrown; i++)
    throwIt(layer, {
      html: from.view === "left-over" ? envelope(i) : i % 2 ? PAPER_BALL : cloth(from.colours[i % from.colours.length]),
      from: from.spots[i % from.spots.length],
      to,
      i,
      delay: 200 + i * 45,
      duration: 640,
      size: [0.9, 0.5],
    });
  basket.style.transformOrigin = "50% 100%";
  play(
    basket,
    [
      { transform: "none" },
      { transform: "scale(1.12,.86)", offset: 0.3 },
      { transform: "scale(.95,1.08)", offset: 0.65 },
      { transform: "none" },
    ],
    420,
    640 + thrown * 45,
  );
}

/** Plays the move to `view`, which stands in `root` now (its data may still be loading). Returns what ends it early. */
export function movePlaces(view: PlaceView, root: HTMLElement, from: LeftView): () => void {
  window.scrollTo({ top: 0, behavior: "instant" });
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.setAttribute("inert", "");
  layer.style.cssText = "position:fixed;inset:0;z-index:15;overflow:hidden;pointer-events:none";
  const old = document.createElement("div");
  old.style.cssText = `position:absolute;left:${from.rect.x}px;top:${from.rect.y}px;width:${from.rect.w}px;height:${from.rect.h}px`;
  old.append(from.copy);
  layer.append(old);
  (root.parentElement ?? document.body).append(layer);
  from.restore(from.copy);

  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  const hidden = root.animate([{ opacity: 0 }, { opacity: 0 }], { duration: WAIT, fill: "both" });
  const end = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    layer.remove();
    for (const animation of root.getAnimations({ subtree: true }))
      if (!(animation instanceof CSSAnimation) && !(animation instanceof CSSTransition)) animation.cancel();
  };
  const since = performance.now();
  const begin = () => {
    // every view has its cloud once its data is here
    if (!part(root, "cloud") && performance.now() - since < WAIT) {
      frame = requestAnimationFrame(begin);
      return;
    }
    hidden.cancel();
    if (calm()) {
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: "both" });
      root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
      timer = setTimeout(end, 260);
      return;
    }
    timer = setTimeout(end, WHOLE);
    if (view === "day") close(root, layer, from);
    else open(view, root, old, layer, from);
  };
  begin();
  return end;
}
