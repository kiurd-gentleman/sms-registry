import type { NextConfig } from "next";

// Dev Studio (D-089). Local only: `npm run dev` binds 127.0.0.1:4100 and src/proxy.ts refuses other hosts.
const nextConfig: NextConfig = {
  // Both AI SDKs start a native program they find on disk, so they must not be bundled (Codex: D-148).
  serverExternalPackages: ["@anthropic-ai/claude-agent-sdk", "@openai/codex-sdk"],
  devIndicators: false,
};

export default nextConfig;
