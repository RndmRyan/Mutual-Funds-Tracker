import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page is per-user and read live from Postgres, so there is nothing to
  // prerender or cache: pages render on request.
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  // FundLens briefly lived under /FundLens; keep any links shared then working.
  async redirects() {
    return [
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
