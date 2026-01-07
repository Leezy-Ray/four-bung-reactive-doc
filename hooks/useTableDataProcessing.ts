import { useMemo } from 'react';
import type { TableRow, MetricInfo } from '@/types/table';

// 前向填充的最大天数
const MAX_FORWARD_FILL_DAYS = 365;

/**
 * 计算两个日期之间的天数差
 */
const getDaysDiff = (dateStr1: string, dateStr2: string): number => {
  const date1 = new Date(dateStr1);
  const date2 = new Date(dateStr2);
  const diffTime = Math.abs(date2.getTime() - date1.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

/**
 * 对原始数据进行前向填充处理（沿用前值）
 */
export function useTableDataProcessing(
  rawData: TableRow[],
  metrics: MetricInfo[]
): TableRow[] {
  return useMemo(() => {
    if (rawData.length === 0) {
      return rawData;
    }

    // 创建填充后的数据副本
    const filled = rawData.map(row => ({ ...row }));

    // 对每个指标分别进行前向填充
    metrics.forEach((metric: MetricInfo) => {
      let lastValidValue: number | null = null;
      let lastValidDateIndex: number = -1;

      // 从前往后遍历，进行前向填充
      for (let i = 0; i < filled.length; i++) {
        const currentValue = filled[i][metric.columnKey];

        // 如果当前值是非空值，更新 lastValidValue 和 lastValidDateIndex
        if (currentValue !== null && currentValue !== undefined && currentValue !== '-') {
          lastValidValue = typeof currentValue === 'number' ? currentValue : parseFloat(String(currentValue));
          lastValidDateIndex = i;
        } else if (lastValidValue !== null && lastValidDateIndex >= 0) {
          // 如果当前值是空值，但存在前一个有效值
          const currentDate = filled[i].date;
          const lastValidDate = filled[lastValidDateIndex].date;
          const daysSinceLastValid = getDaysDiff(currentDate, lastValidDate);

          // 如果距离最后一个有效值 <= MAX_FORWARD_FILL_DAYS 天，则使用前一个有效值填充
          if (daysSinceLastValid <= MAX_FORWARD_FILL_DAYS) {
            filled[i][metric.columnKey] = lastValidValue;
          } else {
            // 如果距离超过 MAX_FORWARD_FILL_DAYS 天，不再沿用，保持为null
            filled[i][metric.columnKey] = null;
          }
        } else {
          // 如果当前值是空值且没有前一个有效值，保持为null
          filled[i][metric.columnKey] = null;
        }
      }
    });

    return filled;
  }, [rawData, metrics]);
}

