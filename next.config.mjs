/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Build output folder. Defaults to .next. Set NEXT_DIST_DIR (e.g. ".next-check") to run a second
  // dev server or a test build without touching the one you are using: two servers sharing one
  // folder corrupt each other's files ("__webpack_modules__[moduleId] is not a function").
  // Note: Next.js adds "<folder>/types/**/*.ts" to tsconfig.json when it starts; revert that afterwards.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Keep prefetched pages for an hour (default 5 minutes). Every app page is static, so a copy stays right;
  // a click on a page whose copy ran out waits for the host, and a slow reply held clicks for seconds.
  // AppFrame refreshes the copies every few minutes too.
  // devtoolSegmentExplorer wraps segments in a 2-child Fragment during dev SSR, shifting React 19 useId() by 2 bits.
  experimental: { staleTimes: { static: 3600 }, devtoolSegmentExplorer: false },
  // The addresses pages had before, so bookmarks and open tabs still land in the right place.
  // A query string is carried along; one named in `destination` replaces the old one.
  async redirects() {
    const to = (source, destination, query) => ({
      source,
      destination,
      permanent: false,
      ...(query && { has: Object.entries(query).map(([key, value]) => ({ type: "query", key, value })) }),
    });
    return [
      to("/dashboard", "/today"),
      to("/planner", "/routine", { routine: ".+" }),
      to("/planner", "/today?tab=left-over", { tab: "pending" }),
      to("/planner", "/today?tab=mistakes", { tab: "mistakes" }),
      to("/planner", "/plan", { tab: "full_plan" }),
      to("/planner", "/today"),
      to("/planner/manage", "/plan/list"),
      to("/planner/edit", "/plan/list"),
      to("/practice", "/practice/:tab", { tab: "(?<tab>programming|mocks|bookmarks)" }),
      to("/practice/manage", "/practice/pack"),
      to("/stats/question", "/progress/numbers?q=:id", { id: "(?<id>.+)" }),
      to("/stats", "/progress/numbers"),
    ];
  },
  webpack(config) {
    // `import sql from "@/db/schema.sql"` gives the file's text (the database worker runs it).
    config.module.rules.push({ test: /\.sql$/, type: "asset/source" });
    return config;
  },
};
export default nextConfig;
