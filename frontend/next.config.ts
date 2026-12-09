import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: "/webjmr",
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
