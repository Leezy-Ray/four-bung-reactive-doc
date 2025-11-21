import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone', // 启用独立输出，优化 Docker 镜像大小
};

export default nextConfig;

