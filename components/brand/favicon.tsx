// A logo mark as a standalone SVG file, for the favicon. Used live by LogoClock (the tab icon follows the
// sidebar's O) and by scripts/make-icon.tsx, which writes the static fallback app/icon.svg.
import { renderToStaticMarkup } from "react-dom/server";
import type { LogoIdea } from "@/components/brand";

/** `css`: the logo rules (`.logo-…`, components/brand/<logo>/<logo>.css), copied in because a page's CSS
 *  can't reach a favicon. currentColor (the orbits) is the --ink of site.css in the browser's light or
 *  dark mode (theme tokens don't reach a favicon either). */
export function faviconSvg(logo: LogoIdea, css: string): string {
  const { Mark } = logo;
  let inner = renderToStaticMarkup(<Mark bare size={64} />);

  // React's ids («r1», _r_1_…) aren't all valid in an SVG file: rename them
  const ids = [...inner.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  ids.forEach((id, i) => (inner = inner.split(id).join(`m${i}`)));
  // the mark's own crop may be wider than tall: drop its size so it fits, centred, in a square
  inner = inner.replace(/^<svg([^>]*?)\swidth="[^"]*"/, "<svg$1").replace(/^<svg([^>]*?)\sheight="[^"]*"/, "<svg$1");

  const style = css + "svg{color:#12263a}@media (prefers-color-scheme:dark){svg{color:#e8eef5}}";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">` +
    `<style>${style}</style>${inner}</svg>`
  );
}
