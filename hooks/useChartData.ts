/**
 * 图表数据获取 Hook（使用 SWR）
 * 
 * 负责从 API 获取图表数据，并提供智能缓存
 * 策略：30分钟内相同请求不重复发送，使用缓存数据
 */

import useSWR from 'swr';
import { persistentCache } from '@/lib/swr/cache';
import type { ChartData, ApiResponse } from '@/types/chart';

interface UseChartDataParams {
  metricId: string;
  startYear: string;
  endYear: string;
}

interface UseChartDataReturn {
  chartData: Record<string, ChartData> | null;
  metricName: string;
  loading: boolean;
  error: string | null;
}

// SWR fetcher 函数
const fetcher = async (url: string): Promise<ApiResponse> => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Failed to fetch chart data');
  }
  return res.json();
};

export function useChartData({ metricId, startYear, endYear }: UseChartDataParams): UseChartDataReturn {
  // 生成缓存键，如果 metricId 为空则不请求
  // 确保 metricId 是有效的非空字符串
  const isValidMetricId = metricId && metricId.trim() !== '';
  const cacheKey = isValidMetricId
    ? `/api/chart-data?metricId=${metricId}&startYear=${startYear}&endYear=${endYear}`
    : null;

  // 使用 SWR 获取数据，使用自定义持久化缓存
  const { data, error, isLoading, isValidating } = useSWR<ApiResponse>(
    cacheKey,
    fetcher,
    {
      // 使用自定义持久化缓存（30分钟）
      provider: () => persistentCache,
      // 缓存配置：30分钟内不重复请求，但确保首次加载和缓存过期时能请求
      revalidateOnFocus: false,        // 切换标签页时不触发重新验证
      revalidateOnReconnect: false,    // 网络重连时不触发重新验证
      revalidateIfStale: true,         // 数据过期时自动重新验证（确保能获取最新数据）
      revalidateOnMount: true,         // 组件挂载时重新验证（确保首次加载能获取数据）
      dedupingInterval: 30 * 60 * 1000, // 30分钟内相同请求只发一次（去重，避免频繁请求）
      refreshInterval: 0,              // 不自动刷新
      keepPreviousData: true,          // 保持之前的数据，直到新数据加载完成
      // 注意：SWR 会先返回缓存数据（如果有），然后后台验证
      // 如果缓存中没有数据或已过期，会发送新请求
      // 30分钟内相同请求会被去重，不会重复发送
    }
  );

  return {
    chartData: data?.chartData || null,
    metricName: data?.metricName || '',
    // 只在首次加载时显示 loading，后台验证时不显示
    loading: isLoading && !data,
    error: error?.message || null,
  };
}

