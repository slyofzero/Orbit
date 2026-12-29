// The kolam on the Programming page: a floor of dots and a line that loops round them. The more questions are solved,
// the more dots the line has gone round, growing from the middle outwards and always the same left and right.

export type KolamDot = { x: number; y: number; done: boolean };
export type Kolam = { dots: KolamDot[]; lines: string[] };

/** How far a loop stays from its dot on a side where it turns back (1 = the edge of the dot's own square). */
const TURN = 0.62;

const key = (x: number, y: number) => `${x},${y}`;
const round = (n: number) => Number(n.toFixed(3));

/** The dots of the floor: a wide diamond, `reach` dots each way from the middle and `rows` rows up and down. */
export function kolamDots(reach: number, rows: number): { x: number; y: number }[] {
  const dots: { x: number; y: number }[] = [];
  for (let y = -rows; y <= rows; y++) {
    const wide = Math.round(reach * (1 - Math.abs(y) / (rows + 1)));
    for (let x = -wide; x <= wide; x++) dots.push({ x, y });
  }
  return dots;
}

/** The dots a line of this share has gone round: nearest the middle first, a dot and its mirror images together. */
export function kolamDone(dots: { x: number; y: number }[], share: number): Set<string> {
  const rings = new Map<string, { x: number; y: number }[]>();
  for (const dot of dots) {
    const ring = key(Math.abs(dot.x), Math.abs(dot.y));
    rings.set(ring, [...(rings.get(ring) ?? []), dot]);
  }
  const order = [...rings.values()].sort(
    (a, b) => a[0].x ** 2 + 3 * a[0].y ** 2 - (b[0].x ** 2 + 3 * b[0].y ** 2) || Math.abs(a[0].y) - Math.abs(b[0].y),
  );
  const goal = Math.min(1, Math.max(0, share)) * dots.length;
  const done = new Set<string>();
  for (const ring of order) {
    // any answer shows something; the last loop closes only when everything is solved
    if (share < 1 && done.size > 0 && done.size + ring.length > goal) break;
    if (share <= 0) break;
    for (const dot of ring) done.add(key(dot.x, dot.y));
  }
  return done;
}

/** Whether the line crosses from this dot to the next one, rather than turning back between them. */
function crosses(a: { x: number; y: number }, b: { x: number; y: number }, done: Set<string>): boolean {
  if (!done.has(key(a.x, a.y)) || !done.has(key(b.x, b.y))) return false;
  if (a.y === b.y) return true;
  return a.x % 2 === 0;
}

/** The drawing, one unit = half the space between two dots, the middle dot at 0,0. One line for each dot gone round. */
export function kolam(reach: number, rows: number, share: number): Kolam {
  const dots = kolamDots(reach, rows);
  const done = kolamDone(dots, share);
  const sides = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ] as const;
  const lines = dots
    .filter((dot) => done.has(key(dot.x, dot.y)))
    .map((dot) => {
      const open = sides.map(([sx, sy]) => crosses(dot, { x: dot.x + sx, y: dot.y + sy }, done));
      const at = (n: number) => `${round(dot.x * 2 + n)}`;
      const down = (n: number) => `${round(dot.y * 2 + n)}`;
      return sides
        .map(([ax, ay], i) => {
          const [bx, by] = sides[(i + 1) % 4];
          const [a, b] = [open[i] ? 1 : TURN, open[(i + 1) % 4] ? 1 : TURN];
          // where the line crosses it runs at 45 degrees, so it goes straight on round the next dot
          const pull = 0.36;
          const from = [ax * a + bx * pull - (open[i] ? ax * pull : 0), ay * a + by * pull - (open[i] ? ay * pull : 0)];
          const openB = open[(i + 1) % 4];
          const to = [bx * b + ax * pull - (openB ? bx * pull : 0), by * b + ay * pull - (openB ? by * pull : 0)];
          const start = `M${at(ax * a)} ${down(ay * a)}`;
          return `${start}C${at(from[0])} ${down(from[1])} ${at(to[0])} ${down(to[1])} ${at(bx * b)} ${down(by * b)}`;
        })
        .join("");
    });
  return { dots: dots.map((dot) => ({ x: dot.x * 2, y: dot.y * 2, done: done.has(key(dot.x, dot.y)) })), lines };
}
