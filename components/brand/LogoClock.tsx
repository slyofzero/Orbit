"use client";
// Drives the Orbit logo (mounted once, in the root layout): picks a random mark on load, then a different
// random mark after a random 10 to 25 minutes (lib/logoCycle.ts), and draws the same mark as the browser
// tab's favicon, its orbits in the page's --ink (Orbit's theme, redrawn when it changes). Every OrbitLogo reads the mark from `logoAtom` (lib/global/logo.ts).
import { useEffect, useState } from "react";
import { O_MARKS } from "@/components/brand";
import { faviconSvg } from "@/components/brand/favicon";
import { useLogo } from "@/lib/global";
import { firstLogo, logoDelay, nextLogo } from "@/lib/logoCycle";

export function LogoClock() {
  const { logo, setLogo } = useLogo();

  // first mark on load
  useEffect(() => {
    setLogo((l) => l ?? firstLogo(O_MARKS.length, Math.random()));
  }, [setLogo]);

  // the next mark, 10 to 25 minutes after this one
  useEffect(() => {
    if (logo === null) return;
    const id = setTimeout(() => setLogo(nextLogo(logo, O_MARKS.length, Math.random())), logoDelay(Math.random()));
    return () => clearTimeout(id);
  }, [logo, setLogo]);

  // the orbits' colour: the page's --ink, which follows Orbit's theme (data-theme on <html>, or the device's
  // light / dark when the theme is System)
  const [ink, setInk] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setInk(getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || null);
    read();
    const watch = new MutationObserver(read);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const device = window.matchMedia("(prefers-color-scheme: dark)");
    device.addEventListener("change", read);
    return () => {
      watch.disconnect();
      device.removeEventListener("change", read);
    };
  }, []);

  // the favicon follows
  useEffect(() => {
    if (logo === null) return;
    setFavicon("data:image/svg+xml," + encodeURIComponent(faviconSvg(O_MARKS[logo], logoCss(), ink ?? undefined)));
  }, [logo, ink]);

  return null;
}

let cachedCss: string | null = null;
/** every `.logo-…` rule in the page's style sheets (read once) */
function logoCss(): string {
  if (cachedCss !== null) return cachedCss;
  const out: string[] = [];
  const walk = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        if (rule.selectorText.includes(".logo-")) out.push(rule.cssText);
      } else if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      walk(sheet.cssRules);
    } catch {
      // a sheet from another origin can't be read; the logo rules are in our own
    }
  }
  cachedCss = out.join("");
  return cachedCss;
}

/** Point every icon link at the mark: Next's own (from the static fallback app/icon.svg) and one of our
 *  own, last in <head>, so whichever the browser picks shows the current mark. */
function setFavicon(href: string) {
  if (!document.querySelector("link#orbit-favicon")) {
    const link = document.createElement("link");
    link.id = "orbit-favicon";
    link.rel = "icon";
    link.type = "image/svg+xml";
    document.head.appendChild(link);
  }
  document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]').forEach((l) => {
    l.type = "image/svg+xml";
    l.href = href;
  });
}
