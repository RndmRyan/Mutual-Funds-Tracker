import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is per-user and read live from Postgres, so there is nothing to
  // prerender or cache: pages render on request.
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async redirects() {
    return [
      // The app was called FundLens until Dec 2026. Old links move to the new address; /api stays
      // put so the auth callback and the public stats feed keep answering on the old host too.
      {
        source: "/:path((?!api/).*)",
        has: [{ type: "host", value: "fundlens-pk.vercel.app" }],
        destination: "https://investoptics.vercel.app/:path",
        permanent: true,
      },
      // Leaderboard and Compare are one tab now; the leaderboard is what /compare shows first.
      { source: "/leaderboard", destination: "/compare", permanent: true },
      // It also briefly lived under /FundLens; keep any links shared then working.
      { source: "/FundLens", destination: "/", permanent: false },
      { source: "/FundLens/:path*", destination: "/:path*", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
