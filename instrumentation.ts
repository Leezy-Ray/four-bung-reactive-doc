/**
 * Next.js Instrumentation Hook
 * 
 * 此文件在服务器启动时自动执行，用于初始化定时任务等服务器端代码
 * 注意：instrumentation.ts 在 Next.js 13+ 中自动支持，无需在配置中启用
 */

export async function register() {
  // 只在服务器端运行
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      // 动态导入定时任务调度器
      const { startFileCleanupScheduler } = await import('@/lib/cron/file-cleanup-scheduler');
      
      // 启动文件清理定时任务
      startFileCleanupScheduler();
    } catch (error) {
      // 如果 node-cron 不可用，记录警告但不阻止应用启动
      console.warn('[Instrumentation] 无法启动文件清理定时任务:', error);
      console.warn('[Instrumentation] 这可能是由于 standalone 模式未正确包含 node-cron 依赖');
      console.warn('[Instrumentation] 应用将继续运行，但定时清理功能将不可用');
    }
  }
}

