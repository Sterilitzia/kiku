import type { NextConfig } from "next";

const root = process.cwd();

const nextConfig: NextConfig = {
  // Loaded by Node at runtime instead of being bundled (native addons, and
  // large SDKs that would otherwise slow every compile).
  serverExternalPackages: [
    "better-sqlite3",
    "sharp",
    "@aws-sdk/client-s3",
    "@aws-sdk/s3-request-presigner",
    "@smithy/node-http-handler",
    "music-metadata",
  ],
  // Pin the project root so a stray lockfile or package.json in a parent
  // directory can't make Next scan far outside the project.
  turbopack: { root },
  outputFileTracingRoot: root,
  devIndicators: false,
  // Don't let `next dev` write an AGENTS.md into the repo.
  agentRules: false,
};

export default nextConfig;
