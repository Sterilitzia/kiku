import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Heavy server-only packages — let Node require() them at runtime instead
  // of having webpack bundle the whole tree. Without this, the first hit on
  // /api/stream/[id], /api/cover/[id], or ingest routes can hang the dev
  // server for tens of seconds bundling the AWS SDK.
  serverExternalPackages: [
    "better-sqlite3",
    "@aws-sdk/client-s3",
    "@aws-sdk/s3-request-presigner",
    "@smithy/node-http-handler",
    "music-metadata",
  ],
  // Pin the workspace root explicitly. There's a stray package.json in $HOME
  // (an old dat.gui experiment) which makes Next auto-infer the home dir as
  // root and trace-scan the entire home tree on every compile — webpack hangs
  // forever.
  outputFileTracingRoot: process.cwd(),
  devIndicators: false,
  // Turbopack hangs silently on startup with this Next 16.2.7 build
  // (no port bind, no error). Sticking with webpack until upstream fixes.
};

export default nextConfig;
