// A ref for the grid that holds a page's sticky side card (a question palette): sets `--fit-h` on it to the room
// left between the grid's top and the bottom of the screen (less a small gap), so the card can take
// `max-h-(--fit-h)` and the page header plus the card fill exactly one screen. Kept up to date when the window
// resizes or the content above moves. A plain function (not a hook), so it can sit on an element rendered after an
// early return: `<div ref={fitToScreen}>`.

const GAP = 24; // px left under the card
const FLOOR = 320; // px: never shorter than this, even when the header is very tall

export function fitToScreen(el: HTMLElement | null) {
  if (!el) return;
  const fit = () => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    el.style.setProperty("--fit-h", `${Math.max(FLOOR, Math.round(window.innerHeight - top - GAP))}px`);
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(document.body);
  window.addEventListener("resize", fit);
  return () => {
    ro.disconnect();
    window.removeEventListener("resize", fit);
  };
}
