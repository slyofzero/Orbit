// Tall grass for the Bookmarks picture: the same blades every time, so the server and the browser draw the same thing.

export type Blade = { path: string; tone: 0 | 1 | 2; seed: { x: number; y: number } | null };

const round = (n: number) => Number(n.toFixed(1));

/** `count` blades standing on `ground` between 0 and `width`, up to `tall` high; `turn` gives another patch. */
export function grassBlades(width: number, ground: number, tall: number, count: number, turn: number): Blade[] {
  return Array.from({ length: count }, (_, i) => {
    const a = Math.abs(Math.sin((i + 1) * 12.9898 + turn * 78.233) * 43758.5453) % 1;
    const b = Math.abs(Math.sin((i + 1) * 39.346 + turn * 11.135) * 24634.6345) % 1;
    const x = ((i + a * 0.9) / count) * width;
    // shorter towards both ends, so the patch ends as a mound and not a cut
    const mound = 0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, Math.max(0, x / width))) ** 0.6;
    const height = tall * (0.55 + b * 0.45) * mound;
    const lean = (a - 0.5) * tall * 0.7;
    const half = 3 + b * 3.5;
    const tipX = x + lean;
    const tipY = ground - height;
    const midY = ground - height * 0.6;
    const path =
      `M${round(x - half)} ${round(ground)}Q${round(x - half + lean * 0.15)} ${round(midY)} ${round(tipX)} ${round(tipY)}` +
      `Q${round(x + half + lean * 0.3)} ${round(midY)} ${round(x + half)} ${round(ground)}Z`;
    return { path, tone: (i % 3) as 0 | 1 | 2, seed: i % 7 === 3 ? { x: round(tipX), y: round(tipY) } : null };
  });
}
