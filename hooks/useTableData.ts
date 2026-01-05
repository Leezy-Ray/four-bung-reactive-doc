/**
 * 表格数据获取 Hook（使用 SWR Immutable）
 * 
 * 负责从 API 获取表格数据，并提供不可变缓存
 * 策略：数据获取后永远不会自动重新验证，避免组件重新渲染时触发不必要的请求
 * 
 * 注意：如果需要刷新数据，可以通过 mutate 函数手动触发
 */

import useSWRImmutable from 'swr/immutable';

interface MetricInfo {
  id: number;
  name: string;
  columnKey: string;
}

interface TableRow {
  date: string;
  [key: string]: string | number | null;
}

interface ApiResponse {
  success: boolean;
  data?: TableRow[];
  metrics?: MetricInfo[];
  error?: string;
}

interface UseTableDataParams {
  metricIds: number[];
  startDate: string;
  endDate: string;
}

interface UseTableDataReturn {
  data: TableRow[];
  metrics: MetricInfo[];
  loading: boolean;
  error: string | null;
}

// SWR fetcher 函数
const fetcher = async (url: string): Promise<ApiResponse> => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Failed to fetch table data');
  }
  return res.json();
};

export function useTableData({ metricIds, startDate, endDate }: UseTableDataParams): UseTableDataReturn {
  // 生成缓存键 - 使用稳定的字符串，避免引用不稳定问题
  // 对 metricIds 排序确保相同的 ID 集合生成相同的 key
  const sortedMetricIds = [...metricIds].sort((a, b) => a - b);
  const cacheKey = metricIds.length > 0 && startDate && endDate
    ? `/api/table-data?metricIds=${sortedMetricIds.join(',')}&startDate=${startDate}&endDate=${endDate}`
    : null;

  // 使用 SWR Immutable 获取数据
  // useSWRImmutable 等同于 useSWR + { revalidateIfStale: false, revalidateOnFocus: false, revalidateOnReconnect: false }
  // 数据一旦获取就不会再重新验证，除非手动触发 mutate
  const { data, error, isLoading } = useSWRImmutable<ApiResponse>(
    cacheKey,
    fetcher,
    {
      dedupingInterval: 60000,  // 60秒内相同请求只发一次（去重）
    }
  );

  return {
    data: data?.data || [],
    metrics: data?.metrics || [],
    // 只有在首次加载（isLoading）且没有缓存数据时才显示加载状态
    loading: isLoading,
    error: error?.message || (data?.success === false ? data.error : null) || null,
  };
}

