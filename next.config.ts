import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Prompts, schedule and popularity cache are read from disk at runtime by the API routes.
  outputFileTracingIncludes: {
    "/api/**/*": ["./data/prompts/**/*", "./data/schedule.json", "./data/cache/popularity.json", "./data/popularity/*.csv"],
  },
};

export default nextConfig;
