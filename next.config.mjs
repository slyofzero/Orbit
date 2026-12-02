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
  experimental: { staleTimes: { static: 3600 } },
  webpack(config) {
    // `import sql from "@/db/schema.sql"` gives the file's text (the database worker runs it).
    config.module.rules.push({ test: /\.sql$/, type: "asset/source" });
    return config;
  },
};
export default nextConfig;
