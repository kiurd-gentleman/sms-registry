import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Registry data (balances, overdue flags, results) must always be live, so pages render per request.
  // Next 16 scaffolds cacheComponents: true; we opt out deliberately (see README "Decisions").
  cacheComponents: false,
  serverExternalPackages: ["pg"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
