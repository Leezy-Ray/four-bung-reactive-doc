#!/bin/bash

set -e

# 颜色输出
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# 清理 Docker 资源函数
cleanup_docker() {
    # 检查 Docker 是否可用
    if ! command -v docker &> /dev/null; then
        echo -e "${YELLOW}⚠️  Docker 未安装，跳过清理${NC}"
        return 0
    fi
    
    echo -e "${GREEN}🧹 清理 Docker 资源...${NC}"
    
    # 显示清理前的存储使用情况
    echo -e "${YELLOW}清理前的存储使用情况:${NC}"
    docker system df 2>/dev/null || echo "   Docker 未运行或无法访问"
    
    # 清理未使用的镜像（保留最近 24 小时内的，避免删除正在使用的镜像）
    echo -e "${YELLOW}清理未使用的镜像（保留 24 小时内）...${NC}"
    docker image prune -a -f --filter "until=24h" 2>/dev/null || {
        echo -e "${YELLOW}  ⚠️  镜像清理失败，继续执行${NC}"
    }
    
    # 清理已停止的容器
    echo -e "${YELLOW}清理已停止的容器...${NC}"
    docker container prune -f 2>/dev/null || {
        echo -e "${YELLOW}  ⚠️  容器清理失败，继续执行${NC}"
    }
    
    # 清理未使用的构建缓存和网络（不清理卷，避免删除数据）
    echo -e "${YELLOW}清理构建缓存和未使用的资源...${NC}"
    docker system prune -f 2>/dev/null || {
        echo -e "${YELLOW}  ⚠️  系统清理失败，继续执行${NC}"
    }
    
    # 显示清理后的存储使用情况
    echo -e "${GREEN}清理后的存储使用情况:${NC}"
    docker system df 2>/dev/null || echo "   Docker 未运行或无法访问"
    
    echo -e "${GREEN}✅ Docker 资源清理完成${NC}"
    echo ""
}

echo -e "${GREEN}🚀 开始部署 Next.js 应用...${NC}"

# 获取脚本所在目录
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR" || exit

# 检查 .env.production 文件
if [ ! -f ".env.production" ]; then
    echo -e "${RED}❌ 错误: .env.production 文件不存在${NC}"
    echo "请先创建 .env.production 文件并配置环境变量"
    exit 1
fi

# 拉取最新代码（如果使用 Git）
if [ -d ".git" ]; then
    echo -e "${YELLOW}📥 拉取最新代码...${NC}"
    git pull origin main || git pull origin master || echo "⚠️  Git pull 失败，继续使用当前代码"
fi

# 在构建前清理 Docker 资源（释放空间）
cleanup_docker

# 重新构建并启动
echo -e "${GREEN}🔨 构建 Docker 镜像...${NC}"
docker-compose build app

# 运行数据库迁移（在重启前）
echo -e "${GREEN}🗄️  执行数据库迁移...${NC}"
docker-compose exec -T app bun run db:migrate 2>/dev/null || {
    echo -e "${YELLOW}⚠️  迁移失败或容器未运行，将在启动后重试${NC}"
}

# 启动服务
echo -e "${GREEN}🔄 启动服务...${NC}"
docker-compose up -d app

# 等待容器启动
echo -e "${YELLOW}⏳ 等待容器启动...${NC}"
sleep 5

# 再次尝试迁移（如果之前失败）
if ! docker-compose exec -T app bun run db:migrate 2>/dev/null; then
    echo -e "${YELLOW}⚠️  数据库迁移失败，请手动检查${NC}"
    echo "   运行: docker-compose exec app bun run db:migrate"
fi

# 检查服务状态
echo -e "${GREEN}📊 检查服务状态...${NC}"
docker-compose ps

# 部署完成后再次清理（清理构建过程中产生的临时资源）
echo ""
cleanup_docker

# 显示日志提示
echo ""
echo -e "${GREEN}✅ 部署完成！${NC}"
echo ""
echo "📊 查看日志:"
echo "   docker-compose logs -f app"
echo ""
echo "🔍 检查服务状态:"
echo "   docker-compose ps"
echo ""
echo "🐛 进入容器调试:"
echo "   docker-compose exec app sh"


