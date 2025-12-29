import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone', // 启用独立输出，优化 Docker 镜像大小
  // 注意：instrumentation.ts 在 Next.js 13+ 中自动支持，无需在配置中启用
  
  // 确保服务器端依赖被正确包含在 standalone 输出中
  serverExternalPackages: ['node-cron'],
  
  // 旧版浏览器兼容性配置（支持 Chrome 109 等）
  compiler: {
    // 生产环境移除 console.log
    removeConsole: process.env.NODE_ENV === 'production',
  },
  
  // 实验性功能：启用旧版浏览器支持
  experimental: {
    // 强制使用 SWC 进行转译，确保兼容性
    forceSwcTransforms: true,
  },
  
  // Turbopack 配置（Next.js 16 默认使用 Turbopack）
  turbopack: {
    // 解析别名配置
    resolveAlias: {
      // 处理某些 Node.js 模块在浏览器中的 fallback
      fs: { browser: '' },
      net: { browser: '' },
      tls: { browser: '' },
    },
  },
  
  // Webpack 配置（作为 fallback，当使用 --webpack 标志时）
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // 客户端配置：处理某些 Node.js 模块在浏览器中的 fallback
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
      };
    }
    return config;
  },
};

export default nextConfig;

