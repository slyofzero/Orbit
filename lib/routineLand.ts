// The village life drawn on the Routine page's ground (components/routine/RoutineGround.tsx): each part of a step
// lies on its own hill, small things stand at the edges clear of the words, and tall grass closes the page.
// Pure: numbers in, SVG markup out. Everything is drawn from fixed shapes and numbers, never from the user's text.

const sown = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5;
  return x - Math.floor(x);
};
const genda = (x: number, y: number, r: number, c = "#f2932c"): string =>
  `<g fill="${c}">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<circle cx="${(x + Math.cos(i * 0.785) * r * 0.68).toFixed(1)}" cy="${(y + Math.sin(i * 0.785) * r * 0.68).toFixed(1)}" r="${(r * 0.42).toFixed(1)}"/>`).join("")}<circle cx="${x}" cy="${y}" r="${(r * 0.7).toFixed(1)}"/></g><circle cx="${x}" cy="${y}" r="${(r * 0.34).toFixed(1)}" fill="#ffc95e"/>`; // a marigold
const warli = (x: number, y: number): string =>
  `<g transform="translate(${x} ${y})" fill="#fbeed6" stroke="#fbeed6" stroke-width="1.100" stroke-linecap="round"><circle cy="-15.500" r="1.900" stroke="none"/><path d="M-4-13H4L0-8ZM0-8L3.500-3.500H-3.500Z" stroke="none"/><path d="M-4-13L-7-9M4-13L7-17M-2-3.500L-4 1M2-3.500L4 1" fill="none"/></g>`;
const palm = (x: number, h: number, lean: number, z: number): string =>
  `<path d="M${x} 1Q${x + lean * 0.2} ${-h * 0.5} ${x + lean} ${-h}" fill="none" stroke="#8a5a3c" stroke-width="${6 * z}" stroke-linecap="round"/><g transform="translate(${x + lean} ${-h}) scale(${z})">${[-172, -138, -100, -62, -28, 8, 160].map((a, i) => `<path class="${i % 2 ? "land-a" : "land-b"}" transform="rotate(${a})" d="M0 0Q17-9 35 ${Math.abs(a) > 90 ? -7 : 7}Q16 4 0 0Z"/>`).join("")}<g fill="#8a4b2a"><circle cx="-4" cy="4" r="3.600"/><circle cx="4" cy="4.500" r="3.600"/></g></g>`;
const matka = (x: number, y: number, z: number, c: string): string =>
  `<g transform="translate(${x} ${y}) scale(${z})"><path d="M-7-25H7L6-20Q16-17 16-9Q15 1 6 1H-6Q-15 1-16-9Q-16-17-6-20Z" fill="${c}"/><path d="M-8.500-26.500h17" stroke="#8a3f22" stroke-width="3.500" stroke-linecap="round"/><path d="M-15-11l5-4 5 4 5-4 5 4 5-4 5 4" fill="none" stroke="#fbeed6" stroke-width="1.500"/><path d="M-13-5H13" stroke="#fbeed6" stroke-width="1.200" stroke-dasharray="1.500 3" stroke-linecap="round"/></g>`;
const LIFE = {
  palms: palm(-12, 80, 12, 1) + palm(14, 54, -4, 0.8),
  // a peepal with threads round the trunk
  peepal: `<path d="M-11 1Q-5-18-8-42H9Q6-18 13 1Q0-4-11 1Z" fill="#7a4d35"/><path d="M-7.500-15H8M-7.500-19H7.500M-7.500-23H7.500" stroke="var(--brick)" stroke-width="1.700"/><g class="land-a"><circle cx="-24" cy="-46" r="17"/><circle cx="25" cy="-48" r="17"/><circle cy="-44" r="16"/></g><g class="land-b"><circle cx="-14" cy="-64" r="20"/><circle cx="14" cy="-65" r="20"/><circle cy="-52" r="16"/></g><path d="M-31-32v13M-23-30v18M24-32v16M32-33v11" stroke="#7a4d35" stroke-width="1.700" stroke-linecap="round"/>`,
  // a mud house: tiled roof, white paintings, a marigold string over the door
  ghar: `<path d="M-36 1V-36H36V1Z" fill="#bd6f45"/><path d="M-36 1V-7H36V1Z" fill="#8a4128"/><path d="M-47-31L-31-62H31L47-31Z" fill="var(--brick-dark)"/><path d="M-38-47q4 5 8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0M-44-36q4.400 5 8.800 0t8.800 0t8.800 0t8.800 0t8.800 0t8.800 0t8.800 0t8.800 0t8.800 0t8.800 0" fill="none" stroke="#6e2a1c" stroke-width="1.700"/>${warli(-25, -10)}${warli(27, -10)}<path d="M-9 1V-24H13V1Z" fill="#5b2f24"/><path d="M2-24V1" stroke="#8a5a3c" stroke-width="1.500"/><path d="M-12-26q7 6 14 0q7 6 14 0" fill="none" stroke="#f2932c" stroke-width="3.600" stroke-linecap="round" stroke-dasharray=".1 3.700"/><g class="land-smoke"><circle cx="22" cy="-70" r="4"/><circle cx="27" cy="-80" r="5.500"/><circle cx="24" cy="-93" r="7"/></g>`,
  gaay: `<path d="M-17 1V-16M-10 1V-15M16 1V-15M23 1V-17" stroke="#e6d3b8" stroke-width="5"/><path d="M28-32Q35-24 32-11" fill="none" stroke="#e6d3b8" stroke-width="2.200"/><path d="M32-12l-2 7h4Z" fill="#5b3a30"/><path d="M-22-28Q-19-35-14-35Q-10-44-3-36Q14-36 27-34Q32-27 28-15Q4-8-19-14Q-26-20-22-28Z" fill="#fbeed6"/><path d="M-20-31L-29-41L-37-37L-43-26Q-42-21-36-22L-28-26Q-26-16-19-15Z" fill="#fbeed6"/><path d="M-31-41Q-37-46-34-53M-28-41Q-25-47-28-54" fill="none" stroke="#7a4d35" stroke-width="2.600" stroke-linecap="round"/><path d="M-27-38l8-1l-6 6Z" fill="#e6d3b8"/><circle cx="-35" cy="-33" r="1.500" fill="#2a1a1a"/><path d="M-43-26Q-42-21-37-22L-39-28Z" fill="#d99c86"/><path d="M-23-35Q-28-25-22-17" fill="none" stroke="#f2932c" stroke-width="4" stroke-linecap="round" stroke-dasharray=".1 4.200"/><path d="M-24-15h5l1 5h-7Z" fill="#ffc95e"/>`,
  mor: `<path d="M-2-9V1M4-9V1" stroke="#7a4d35" stroke-width="1.700"/><path d="M0-25Q30-32 50-5Q51 1 44 1Q22 0 0-10Z" class="land-a"/>${[
    [16, -18],
    [27, -16],
    [37, -9],
    [23, -8],
    [44, -3],
    [33, -4],
  ]
    .map(
      ([x, y]) =>
        `<circle cx="${x}" cy="${y}" r="3.600" fill="#ffc95e"/><circle cx="${x}" cy="${y}" r="1.900" fill="#1f5fa8"/>`,
    )
    .join(
      "",
    )}<path d="M10-22Q9-7-3-8Q-14-9-13-20Q-12-30-17-37Q-19-43-14-44Q-8-44-7-36Q-5-26 3-26Z" fill="#2b7fc4"/><path d="M-18-41l-6 2.500l6 1Z" fill="#ffc95e"/><circle cx="-15" cy="-40.500" r="1.100" fill="#fff"/><path d="M-13-44l-3-7M-12-44v-8M-11-44l4-6.500" stroke="#2b7fc4" stroke-width="1"/><g fill="#2b7fc4"><circle cx="-16" cy="-52" r="1.700"/><circle cx="-12" cy="-53" r="1.700"/><circle cx="-7" cy="-51" r="1.700"/></g>`,
  matke: matka(-15, 0, 1, "#c2643a") + matka(16, 0, 0.9, "#a94f2e") + matka(0, -25, 0.72, "#d17a48"),
  genda: [
    [-24, 17],
    [-13, 28],
    [0, 19],
    [11, 30],
    [23, 18],
  ]
    .map(
      ([x, h], i) =>
        `<path d="M${x} 1Q${x + 2}-${h / 2} ${x}-${h}M${x} -4q-6-2-7-7M${x + 1} -7q6-1 7-6" class="land-stem"/>${genda(x, -h, 7, i % 2 ? "#f2932c" : "#e86f1c")}`,
    )
    .join(""),
  tulsi: `<path d="M-20 1V-5H20V1ZM-14-5V-27H14V-5ZM-18-27V-32H18V-27Z" fill="#fbeed6"/><path d="M-20-5H20M-18-27H18" stroke="var(--brick)" stroke-width="2.200"/><path d="M-6-6V-14a6 6 0 0 1 12 0V-6Z" fill="#8a4128"/><path d="M-4.500-9.500H4.500Q3-6.500 0-6.500T-4.500-9.500Z" fill="#e6a15e"/><path class="land-flame" d="M0-9.500q-3-3 0-7.500q3 4.500 0 7.500Z" fill="#ffc95e"/><path d="M0-32V-46M-5-32L-9-43M5-32L9-43" stroke="#7a4d35" stroke-width="2"/><g class="land-b"><circle cx="-10" cy="-44" r="6.500"/><circle cx="10" cy="-44" r="6.500"/><circle cy="-51" r="8"/><circle cy="-42" r="6.500"/></g>`,
  // a rope cot with a pillow
  khaat: `<path d="M-36 1V-23M36 1V-23M-26 -3V-14M26-3V-14" stroke="#7a4d35" stroke-width="4.500" stroke-linecap="round"/><path d="M-36-17H36L30-10H-30Z" fill="#fbeed6"/><path d="M-30-17l7 7M-20-17l7 7M-10-17l7 7M0-17l7 7M10-17l7 7M20-17l7 7M-23-17l-6 6M-13-17l-7 7M-3-17l-7 7M7-17l-7 7M17-17l-7 7M27-17l-7 7" stroke="#d99a5b" stroke-width="1.300"/><path d="M-36-17H36" stroke="#8a5a3c" stroke-width="4"/><rect x="-32" y="-28" width="21" height="10" rx="4.500" fill="var(--brick)"/><path d="M-26-28v10M-17-28v10" stroke="#ffc95e" stroke-width="1.500"/>`,
  // chai on a clay stove
  chulha: `<ellipse cx="4" cy="-14" rx="105" ry="58" class="land-glow"/><path d="M-38 2Q-40-24-28-27H28Q40-24 38 2H18V-6Q17-17 0-17T-18-6V2Z" fill="#a9583a"/><path d="M-33-20H-22M22-20H33M-35-10H-25M25-10H35" stroke="#fbeed6" stroke-width="1.700" stroke-dasharray="2 3"/><path d="M-26 2L12-3M26 2L-10-4" stroke="#7a4d35" stroke-width="6" stroke-linecap="round"/><g class="land-flame"><path d="M-13 0Q-16-9-6-19Q-3-12 1-22Q6-13 8-17Q17-8 12 0Z" fill="var(--brick)"/><path d="M-6 0Q-7-7 0-13Q7-7 6 0Z" fill="#ffc95e"/></g><path d="M-19-28Q-23-50-9-52H9Q23-50 19-28Z" fill="#aab4bd"/><path d="M-19-34H19" stroke="#8792a0" stroke-width="2"/><path d="M18-34Q28-38 31-50L25-51Q22-43 18-42Z" fill="#aab4bd"/><path d="M-10-52H10" stroke="#8792a0" stroke-width="3.500" stroke-linecap="round"/><circle cy="-56" r="3" fill="#7a4d35"/><path d="M-13-52Q-13-70 0-70T13-52" fill="none" stroke="#7a4d35" stroke-width="2.800"/><path d="M31-56q-5-7 0-13t0-12M38-58q-4-6 0-11" class="land-steam"/>${[58, 78].map((x) => `<path d="M${x - 7}-19H${x + 7}L${x + 5} 1H${x - 5}Z" fill="#dfeaf0" opacity=".45"/><path d="M${x - 6.2}-14H${x + 6.2}L${x + 4.6} -.5H${x - 4.6}Z" fill="#c98748"/><path d="M${x - 2.5}-18V0M${x + 2.5}-18V0" stroke="#fff" stroke-width=".8" opacity=".5"/><path d="M${x}-24q-3-4 0-8t0-7" class="land-steam"/>`).join("")}`,
};

type Life = keyof typeof LIFE;

const LEFT: Life[] = ["ghar", "genda", "palms", "gaay", "peepal", "tulsi"];
const RIGHT: Life[] = ["tulsi", "peepal", "khaat", "ghar", "mor", "palms"];
const LOW: Life[] = ["matke", "gaay", "genda", "mor", "khaat"]; // a short part only has room for low things
const PHONE: Life[] = ["genda", "matke", "mor", "tulsi", "gaay"];

export type LandInput = {
  width: number;
  height: number;
  gutter: number; // the page's side margin: the room the small things have
  tops: number[]; // where each part of the step begins
  quest: number;
  step: number;
  night: boolean;
  stove: boolean; // chai on the fire beside the first part
};

/** The hills under the parts of a step, with everything that stands on them. */
export function landMarkup({ width: w, height: h, gutter: g, tops, quest, step, night, stove }: LandInput): string {
  const small = w < 900;
  const amp = small ? 5 : 9;
  const hill = (i: number) => (x: number) =>
    tops[i] -
    3 +
    amp * Math.sin((x / w) * (small ? 5 : 8 + (i % 3) * 2) + i * 2.3) +
    amp * 0.5 * Math.sin((x / w) * 17 + i);
  let out = "";

  tops.forEach((top, i) => {
    const y = hill(i);
    let ridge = `M0 ${y(0).toFixed(1)}`;
    for (let x = 16; x <= w + 16; x += 16) ridge += `L${x} ${y(x).toFixed(1)}`;
    const stand = (kind: Life, x: number, scale = 1) => {
      out += `<g transform="translate(${x.toFixed(1)} ${(y(x) + 2).toFixed(1)}) scale(${scale})">${LIFE[kind]}</g>`;
    };
    if (small) stand(PHONE[(i + quest + step) % 5], w - 40, 0.72);
    else {
      const room = Math.min(1.25, g / 100);
      const tight = i > 0 && top - tops[i - 1] < 150;
      stand(tight ? LOW[(i * 2 + step) % 5] : LEFT[(i + quest * 2 + step) % 6], g * 0.45, room);
      if (i > 0 || w < 1100 || !stove)
        stand(tight ? LOW[(i * 2 + step + 1) % 5] : RIGHT[(i + quest * 2 + step) % 6], w - g * 0.45, room);
      if (i === 0 && w >= 1100 && stove) stand("chulha", w - g - 120, 1.15);
    }
    const deep = Math.round(((i + 1) / tops.length) * 100);
    out += `<path d="${ridge}V${h}H0Z" style="fill:color-mix(in srgb,var(--land-deep) ${deep}%,var(--land-earth))"/><path d="${ridge}" class="land-turf"/>`;
    for (let k = 0; k < w / 85; k++) {
      const x = sown(i * 40 + k) * w;
      const at = y(x);
      const p = (dx: number, dy: number) => `${(x + dx).toFixed(1)} ${(at + dy).toFixed(1)}`;
      out += `<path d="M${p(-5, -6)}L${p(-1, 1)}L${p(0, -9)}L${p(2, 1)}L${p(6, -5)}" class="land-blade"/>`;
    }
  });

  // fireflies at night, a few butterflies by day
  for (let i = 0; i < (small ? 9 : h / 45); i++) {
    const side = sown(i + 3);
    const x = small
      ? sown(i) * w
      : side < 0.42
        ? sown(i) * g
        : side < 0.84
          ? w - sown(i) * g
          : g + sown(i) * (w - 2 * g);
    const y = 20 + sown(i + 60) * (h - 150);
    const delay = `style="animation-delay:-${(sown(i + 9) * 7).toFixed(1)}s"`;
    if (night)
      out += `<g class="land-fly" ${delay}><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" opacity=".25"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.3"/></g>`;
    else if (i % 4 === 0 && !(small && i > 4))
      out += `<g transform="translate(${(small ? w - 26 : x).toFixed(1)} ${y.toFixed(1)})"><g class="land-wing" ${delay}><path d="M0 0Q-13-14-12-2Q-11 8 0 2Q11 8 12-2Q13-14 0 0Z" fill="var(--${["brick", "plum", "pond"][(i / 4) % 3]})"/><path d="M0-4V6" stroke="#3b2a2a" stroke-width="2" stroke-linecap="round"/></g></g>`;
  }
  return out;
}

/** Tall grass and marigolds where the ground ends, at the very bottom of the page. */
export function meadowMarkup(w: number, h: number): string {
  let grass = `M0 ${h}V30`;
  let flowers = "";
  for (let x = 0, k = 0; x < w; k++) {
    const bw = 7 + sown(k) * 9;
    const bh = 8 + sown(k + 200) * 22;
    const n = (value: number) => value.toFixed(1);
    grass += `L${n(x)} 32Q${n(x + bw * 0.4)} ${n(32 - bh * 0.6)} ${n(x + bw * (0.3 + sown(k + 90) * 0.7))} ${n(32 - bh)}Q${n(x + bw * 0.8)} ${n(32 - bh * 0.5)} ${n(x + bw)} 32`;
    if (k % 9 === 4)
      flowers += `<g transform="translate(${n(x)} ${n(34 + sown(k + 5) * 10)}) scale(.8)"><path d="M0 0V-26" class="land-stem"/>${genda(0, -27, 6, k % 2 ? "#e86f1c" : "#f2932c")}</g>`;
    x += bw;
  }
  return `${flowers}<path d="${grass}L${w} ${h}Z" class="land-front"/>`;
}
