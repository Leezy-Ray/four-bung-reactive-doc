/**
 * 图表数据获取 Hook（使用 SWR）
 * 
 * 负责从 API 获取图表数据，并提供智能缓存
 * 策略：先返回缓存数据（快速响应），同时在后台验证数据是否有更新
 */

import { useEffect } from 'react';
import useSWR from 'swr';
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
  const cacheKey = metricId 
    ? `/api/chart-data?metricId=${metricId}&startYear=${startYear}&endYear=${endYear}`
    : null;

  // 使用 SWR 获取数据
  const { data, error, isLoading, isValidating } = useSWR<ApiResponse>(
    cacheKey,
    fetcher,
    {
      // 关键配置：允许后台重新验证，但不在前台显示加载状态
      revalidateOnFocus: false,        // 切换标签页时不触发重新验证（避免用户看到加载状态）
      revalidateOnReconnect: false,    // 网络重连时不触发重新验证
      revalidateIfStale: false,          // ✅ 允许后台重新验证（当数据过期时）
      revalidateOnMount: true,          // ✅ 组件挂载时重新验证（确保切换文档时验证数据）
      dedupingInterval: 2000,            // 2秒内相同请求只发一次（去重，避免频繁请求）
      // 注意：SWR 会先返回缓存数据，然后在后台验证
      // 如果数据有变化，会自动更新；如果数据一致，不更新（用户无感知）
    }
  );

  // // 调试：在开发环境下记录请求状态
  // useEffect(() => {
  //   if (process.env.NODE_ENV === 'development' && cacheKey) {
  //     console.log('[useChartData] Hook called:', {
  //       cacheKey,
  //       hasData: !!data,
  //       isLoading,
  //       isValidating,
  //     });
  //   }
  // }, [cacheKey, data, isLoading, isValidating]);

  return {
    chartData: data?.chartData || null,
    metricName: data?.metricName || '',
    // 只在首次加载时显示 loading，后台验证时不显示
    loading: isLoading && !data,
    error: error?.message || null,
  };
}

