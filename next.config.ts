import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone', // 启用独立输出，优化 Docker 镜像大小
  
  // 确保服务器端依赖被正确包含在 standalone 输出中
  serverExternalPackages: ['node-cron'],
  
  // 旧版浏览器兼容性配置（支持 Chrome 60+ 等）
  compiler: {
    // 生产环境移除 console.log
    removeConsole: process.env.NODE_ENV === 'production',
  },
  
  // 转译第三方包（确保它们的现代语法被编译到目标浏览器版本）
  transpilePackages: [
    'antd',
    '@ant-design',
    'echarts',
    'echarts-for-react',
    'dayjs',
    'lodash-es',
    '@tanstack/react-table',
    'quill',
    'react-quill-new',
    'yjs',
    'y-websocket',
    'y-quill',
  ],
  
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
  
  // Webpack 配置（作为 fallback，当使用 --no-turbopack 标志时）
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
