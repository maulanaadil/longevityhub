import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@repo/contracts", "@repo/ui"],
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
