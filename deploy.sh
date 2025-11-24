#!/bin/bash

set -e

echo "🚀 开始部署 Next.js 应用..."

# 进入项目目录
cd /var/www/my-app/my-app || exit

# 重新构建并启动
echo "🔨 构建并启动 Docker 容器..."
docker-compose --env-file .env.production up -d --build

# 等待容器启动
echo "⏳ 等待容器启动..."
sleep 10

# 运行数据库迁移
echo "🗄️  运行数据库迁移..."
docker-compose exec -T app bun run db:migrate || echo "⚠️  迁移失败，请检查数据库连接"

echo "✅ 部署完成！"
echo "📊 查看日志: docker-compose logs -f app"
echo "🌐 访问地址: http://47.97.61.215:3000"


