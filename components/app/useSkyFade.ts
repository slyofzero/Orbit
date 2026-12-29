// Lets a page on the open sky fade out under the top bar and above the bottom menu while it scrolls (the `.sky-fade`
// mask in styles/rooftop.css). The mask is one window high and has to stay with the window, so its place in the block
// is written to `--sky-fade-y` on every scroll.

import { useLayoutEffect, useRef } from "react";

/** How far down the document an element starts. Not getBoundingClientRect: the page may be travelling (transform). */
function documentTop(element: HTMLElement): number {
  let top = 0;
  for (let at: HTMLElement | null = element; at; at = at.offsetParent as HTMLElement | null) top += at.offsetTop;
  return top;
}

export function useSkyFade<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const place = () => element.style.setProperty("--sky-fade-y", `${window.scrollY - documentTop(element)}px`);
    place();
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, []);
  return ref;
}
