/**
 * 图表数据获取 Hook
 * 
 * 负责从 API 获取图表数据
 */

import { useState, useEffect } from 'react';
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

export function useChartData({ metricId, startYear, endYear }: UseChartDataParams): UseChartDataReturn {
  const [chartData, setChartData] = useState<Record<string, ChartData> | null>(null);
  const [metricName, setMetricName] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!metricId) return;

    const fetchChartData = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const response = await fetch(`/api/chart-data?metricId=${metricId}&startYear=${startYear}&endYear=${endYear}`);
        if (!response.ok) {
          throw new Error('Failed to fetch chart data');
        }
        const data: ApiResponse = await response.json();
        setChartData(data.chartData);
        setMetricName(data.metricName);
      } catch (err) {
        setError('Failed to fetch chart data');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchChartData();
  }, [metricId, startYear, endYear]);

  return { chartData, metricName, loading, error };
}

