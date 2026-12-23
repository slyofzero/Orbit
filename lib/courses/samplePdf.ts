// Writes a small PDF by hand: plain text and simple line drawings, no library. For the sample course and the tests
// (a long one, a scan without text). Plain ASCII text only.

export interface SampleLine {
  text: string;
  x?: number;
  y: number; // from the top, in points (a page is 595 × 842)
  size?: number;
  bold?: boolean;
}
export interface SamplePage {
  lines: SampleLine[];
  /** drawing commands in the PDF's own language, measured from the bottom left */
  draw?: string;
}

const safe = (t: string) => t.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, "\\$&");

export function samplePdf(pages: readonly SamplePage[]): Uint8Array<ArrayBuffer> {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body); // returns its number: they count from 1
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`);
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  pages.forEach((p, i) => {
    const text = p.lines
      .map((l) => `BT /F${l.bold ? 2 : 1} ${l.size ?? 12} Tf ${l.x ?? 64} ${842 - l.y} Td (${safe(l.text)}) Tj ET`)
      .join("\n");
    const stream = `${p.draw ? `q\n${p.draw}\nQ\n` : ""}${text}`;
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${6 + i * 2} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`,
    );
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = "%PDF-1.4\n";
  const at = objects.map((body, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return start;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out) as Uint8Array<ArrayBuffer>;
}

/** Text broken into lines that fit the page, as lines from `y` down. */
export function sampleText(text: string, y: number, size = 12): SampleLine[] {
  const max = Math.floor(467 / (size * 0.5));
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + word.length < max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.map((t, i) => ({ text: t, y: y + i * size * 1.55, size }));
}
