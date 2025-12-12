import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone', // 启用独立输出，优化 Docker 镜像大小
  // 注意：instrumentation.ts 在 Next.js 13+ 中自动支持，无需在配置中启用
};

export default nextConfig;

