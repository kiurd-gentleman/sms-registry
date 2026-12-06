import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Registry data (balances, overdue flags, results) must always be live, so pages render per request.
  // Next 16 scaffolds cacheComponents: true; we opt out deliberately (see README "Decisions").
  cacheComponents: false,
  serverExternalPackages: ["pg"],
  // D-088: the AI assistant moved from its own panel (/agentic, D-083) into the staff panel.
  async redirects() {
    return [
      { source: "/agentic", destination: "/staff/ai", permanent: false },
      { source: "/agentic/:path*", destination: "/staff/ai/:path*", permanent: false },
    ];
  },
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
