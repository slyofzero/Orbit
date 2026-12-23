// Small wording helpers for the Courses screens.

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "just now", "5 min ago", "3 h ago", "yesterday", then the date. */
export function ago(at: number, now = Date.now()): string {
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  if (min < 48 * 60) return "yesterday";
  const d = new Date(at + 330 * 60_000); // IST, like every date in Orbit
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  const year = d.getUTCFullYear() === new Date(now + 330 * 60_000).getUTCFullYear() ? "" : ` ${d.getUTCFullYear()}`;
  return `${d.getUTCDate()} ${month}${year}`;
}

/** "Mira" → "M", "Dr. Lena Vega" → "LV". */
export function initials(name: string): string {
  const words = name
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter((w) => w && !/^(dr|prof|mr|mrs|ms|mx)\.?$/i.test(w));
  const [first, last] = [words[0], words.length > 1 ? words[words.length - 1] : ""];
  return `${[...(first ?? "?")][0]}${[...last][0] ?? ""}`.toUpperCase();
}

/** A text's first words without its markdown, for lists. */
export function excerpt(text: string, max = 140): string {
  const plain = text
    .replace(/```[\s\S]*?```/g, " (code) ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:>|#{1,6}|[-*]|\d+\.)\s+/gm, "")
    .replace(/(\*\*|\+\+|~~)/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max).replace(/\s+\S*$/, "");
  // never half a formula
  return `${(cut.match(/\$/g)?.length ?? 0) % 2 ? cut.slice(0, cut.lastIndexOf("$")) : cut}…`;
}

/** A post, or a part of one, as a quote to answer under. */
export const quoteText = (author: string, text: string) =>
  [`**${author}** wrote:`, "", ...text.trim().split("\n")].map((l) => (l ? `> ${l}` : ">")).join("\n") + "\n\n";
