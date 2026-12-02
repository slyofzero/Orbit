import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/700.css";
import "@/styles/site.css";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { Suspense } from "react";
import { LogoClock } from "@/components/brand/LogoClock";
import { PageTitle } from "@/components/app/PageTitle";

export const metadata: Metadata = {
  title: "Orbit",
  description: "A personal study hub: planner, practice, mock tests and stats.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Applies the saved theme before the first paint, so there is no flash of the wrong theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      {/* Browser extensions (e.g. Grammarly) add attributes to <body> before React loads; ignore just those. */}
      <body suppressHydrationWarning>
        {/* Picks the logo's O (sidebar and favicon) and changes it every 10 to 25 minutes. */}
        <LogoClock />
        {/* The tab's title follows the page (lib/pageTitle.ts); it reads ?tab=, so it needs Suspense. */}
        <Suspense fallback={null}>
          <PageTitle />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
