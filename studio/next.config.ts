import type { NextConfig } from "next";

// Dev Studio (D-089). Local only: `npm run dev` binds 127.0.0.1:4100 and src/proxy.ts refuses other hosts.
const nextConfig: NextConfig = {
  serverExternalPackages: ["@anthropic-ai/claude-agent-sdk"],
  devIndicators: false,
};

export default nextConfig;
