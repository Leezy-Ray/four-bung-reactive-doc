# 使用 Bun 官方镜像
FROM oven/bun:1 AS base

# 安装依赖阶段
FROM base AS deps
WORKDIR /app

# 复制依赖文件
COPY package.json bun.lockb* ./
RUN bun install --frozen-lockfile

# 构建阶段
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# 设置环境变量用于构建
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Next.js 需要在构建时设置 NEXT_PUBLIC_* 环境变量
# 这些值会在构建时被内联到客户端代码中
ARG NEXT_PUBLIC_WS_HOST=fourbungreactivedoc.top
ARG NEXT_PUBLIC_WS_PORT=443
ENV NEXT_PUBLIC_WS_HOST=${NEXT_PUBLIC_WS_HOST}
ENV NEXT_PUBLIC_WS_PORT=${NEXT_PUBLIC_WS_PORT}

# 构建 Next.js 应用
RUN bun run build

# 生产运行阶段
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# 创建非 root 用户
RUN groupadd --system --gid 1001 nodejs || true
RUN useradd --system --uid 1001 --gid nodejs nextjs || true

# 复制必要文件
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

# 确保 node-cron 被正确包含（standalone 模式可能遗漏某些依赖）
# standalone 模式运行时使用 .next/standalone 目录，需要确保 node-cron 在其中
RUN if [ -d "/app/.next/standalone" ]; then \
      mkdir -p /app/.next/standalone/node_modules; \
      if [ ! -d "/app/.next/standalone/node_modules/node-cron" ] && [ -d "/app/node_modules/node-cron" ]; then \
        cp -r /app/node_modules/node-cron /app/.next/standalone/node_modules/; \
        chown -R nextjs:nodejs /app/.next/standalone/node_modules/node-cron; \
      fi; \
    fi

# 确保 uploads 目录存在
RUN mkdir -p /app/public/uploads && chown -R nextjs:nodejs /app/public/uploads

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]

