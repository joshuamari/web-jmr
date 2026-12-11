import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: "/web-jmr",
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
