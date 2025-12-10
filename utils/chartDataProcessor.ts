/**
 * 图表数据处理工具函数
 * 
 * 负责数据转换、插值等处理逻辑
 */

import type { ChartData, DailyDataItem } from '@/types/chart';

/**
 * 计算一年中的第几天（0-365）
 */
export function getDayOfYear(month: number, day: number): number {
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let dayOfYear = day;
  
  for (let i = 0; i < month - 1; i++) {
    dayOfYear += daysInMonth[i];
  }
  
  return dayOfYear - 1;
}

/**
 * 将稀疏的日期数据转换为每日数据（366天）
 * 对缺失数据进行前向填充
 */
export function processChartData(
  chartData: Record<string, ChartData>
): Record<string, Array<DailyDataItem | null>> {
  const allDailyData: Record<string, Array<DailyDataItem | null>> = {};

  Object.entries(chartData).forEach(([year, data]) => {
    const dailyData = new Array(366).fill(null);
    
    // 第一步：将原始数据点映射到对应的日期索引
    data.dates.forEach((date, idx) => {
      const dateParts = date.split('-');
      const month = parseInt(dateParts[1]);
      const day = parseInt(dateParts[2]);
      
      const dayOfYear = getDayOfYear(month, day);
      if (dayOfYear >= 0 && dayOfYear < 366) {
        dailyData[dayOfYear] = {
          value: data.values[idx],
          isOriginal: true
        };
      }
    });
    
    // 找到最后一个有效数据的索引位置
    let maxDataIndex = -1;
    for (let i = 0; i < dailyData.length; i++) {
      if (dailyData[i] !== null) {
        maxDataIndex = i;
      }
    }
    
    // 第二步：对缺失数据进行前向填充
    for (let i = 1; i < 366; i++) {
      if (i > maxDataIndex) {
        dailyData[i] = null;
      } else if (dailyData[i] === null && dailyData[i-1] !== null) {
        dailyData[i] = {
          value: dailyData[i-1].value,
          isOriginal: false
        };
      } else if (dailyData[i] === null) {
        dailyData[i] = null;
      }
    }
    
    allDailyData[year] = dailyData;
  });

  return allDailyData;
}

/**
 * 生成每日标签数组（366个标签）
 */
export function generateDailyLabels(): string[] {
  const dailyLabels: string[] = [];
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  for (let month = 0; month < 12; month++) {
    for (let day = 1; day <= daysInMonth[month]; day++) {
      dailyLabels.push(`${month + 1}-${day}`);
    }
  }
  return dailyLabels;
}

/**
 * 计算每月1号在 dailyLabels 中的索引位置
 */
export function getMonthFirstDayIndices(): number[] {
  const monthFirstDayIndices: number[] = [];
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let currentIndex = 0;
  for (let month = 0; month < 12; month++) {
    monthFirstDayIndices.push(currentIndex);
    currentIndex += daysInMonth[month];
  }
  return monthFirstDayIndices;
}

