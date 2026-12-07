import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Registry data (balances, overdue flags, results) must always be live, so pages render per request.
  // Next 16 scaffolds cacheComponents: true; we opt out deliberately (see README "Decisions").
  cacheComponents: false,
  // The Claude Agent SDK starts the Claude Code program as a child process, so it must not be bundled (D-093).
  // Same for the Codex SDK (D-144): it finds the Codex program by resolving its platform package on disk.
  serverExternalPackages: ["pg", "@anthropic-ai/claude-agent-sdk", "@openai/codex-sdk"],
  // D-088: the AI assistant moved from its own panel (/agentic, D-083) into the staff panel.
  async redirects() {
    return [
      { source: "/agentic", destination: "/staff/ai", permanent: false },
      { source: "/agentic/:path*", destination: "/staff/ai/:path*", permanent: false },
    ];
  },
  // Dev Studio build folders link node_modules from the main checkout; Turbopack only compiles files under its root,
  // so Studio passes a parent folder that holds both (D-097). Unset everywhere else, so normal builds are unchanged.
  ...(process.env.STUDIO_TURBOPACK_ROOT ? { outputFileTracingRoot: process.env.STUDIO_TURBOPACK_ROOT } : {}),
  turbopack: {
    ...(process.env.STUDIO_TURBOPACK_ROOT ? { root: process.env.STUDIO_TURBOPACK_ROOT } : {}),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
