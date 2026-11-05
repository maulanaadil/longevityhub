import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@repo/contracts", "@repo/ui"],
};

export default nextConfig;
