import type { NextConfig } from "next";

// Keep distDir as default .next — we'll symlink .next to C:\nextjs-cache
// outside OneDrive using a directory junction (see setup instructions in README).
const nextConfig: NextConfig = {
  experimental: {
    optimizePackageImports: ['@tanstack/react-query'],
  },
};

export default nextConfig;
