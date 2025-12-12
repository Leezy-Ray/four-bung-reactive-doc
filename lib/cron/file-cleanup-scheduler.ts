/**
 * 文件清理定时任务调度器
 * 
 * 功能：
 * - 每周自动执行一次文件清理
 * - 执行时间在凌晨4:00-5:00之间随机选择
 * - 避免所有实例同时执行（通过随机延迟）
 */

import * as cron from 'node-cron';
import cleanupUnusedFiles from '@/scripts/cleanup-unused-files';

let cleanupJob: cron.ScheduledTask | null = null;
let isScheduled = false;

/**
 * 生成随机执行时间（凌晨4:00-5:00之间，即4:00-4:59）
 * @returns cron 表达式，例如 "34 4 * * 0" (周日凌晨4:34)
 */
function generateRandomSchedule(): string {
  // 随机选择星期几（0-6，0是周日）
  const dayOfWeek = Math.floor(Math.random() * 7);
  
  // 小时固定为4（凌晨4点）
  const hour = 4;
  
  // 随机选择分钟（0-59），确保在4:00-4:59之间
  const minute = Math.floor(Math.random() * 60);
  
  // cron格式: 分钟 小时 日 月 星期
  // 例如: "34 4 * * 0" 表示每周日凌晨4:34
  return `${minute} ${hour} * * ${dayOfWeek}`;
}

/**
 * 启动文件清理定时任务
 */
export function startFileCleanupScheduler() {
  // 避免重复启动
  if (isScheduled) {
    console.log('[文件清理调度器] 定时任务已经启动，跳过重复启动');
    return;
  }
  
  // 只在服务器端运行
  if (typeof window !== 'undefined') {
    return;
  }
  
  try {
    // 生成随机执行时间
    const schedule = generateRandomSchedule();
    const [minute, hour, , , dayOfWeek] = schedule.split(' ');
    const dayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const dayName = dayNames[parseInt(dayOfWeek)];
    
    const formattedMinute = minute.padStart(2, '0');
    
    console.log('========================================');
    console.log('[文件清理调度器] 启动定时任务');
    console.log(`[文件清理调度器] 执行时间: 每周${dayName} 凌晨${hour}:${formattedMinute}`);
    console.log(`[文件清理调度器] 时间范围: 凌晨4:00-4:59（随机选择）`);
    console.log(`[文件清理调度器] Cron表达式: ${schedule}`);
    console.log('========================================');
    
    // 创建定时任务
    cleanupJob = cron.schedule(
      schedule,
      async () => {
        console.log(`[文件清理调度器] 定时任务触发: ${new Date().toISOString()}`);
        
        try {
          await cleanupUnusedFiles();
          console.log('[文件清理调度器] 定时任务执行完成');
        } catch (error) {
          console.error('[文件清理调度器] 定时任务执行失败:', error);
        }
      },
      {
        timezone: 'Asia/Shanghai', // 使用中国时区
      }
    );
    
    isScheduled = true;
    console.log('[文件清理调度器] ✅ 定时任务已启动');
  } catch (error) {
    console.error('[文件清理调度器] ❌ 启动失败:', error);
  }
}

/**
 * 停止文件清理定时任务
 */
export function stopFileCleanupScheduler() {
  if (cleanupJob) {
    cleanupJob.stop();
    cleanupJob = null;
    isScheduled = false;
    console.log('[文件清理调度器] 定时任务已停止');
  }
}

/**
 * 获取定时任务状态
 */
export function getSchedulerStatus() {
  return {
    isScheduled,
    isRunning: cleanupJob !== null,
  };
}

