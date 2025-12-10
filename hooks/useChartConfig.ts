/**
 * 图表配置管理 Hook
 * 
 * 负责管理图表的配置状态（年份、Y轴范围等）
 */

import { useState, useEffect } from 'react';

interface UseChartConfigParams {
  metricId: number;
  startYear: string;
  endYear: string;
  yAxisMin?: number;
  yAxisMax?: number;
  onConfigUpdate?: (config: {
    metricId?: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => void;
}

interface UseChartConfigReturn {
  selectedMetricId: string;
  localStartYear: string;
  localEndYear: string;
  localYAxisMin: string;
  localYAxisMax: string;
  saveConfig: (updates: {
    metricId?: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => void;
}

export function useChartConfig({
  metricId,
  startYear,
  endYear,
  yAxisMin,
  yAxisMax,
  onConfigUpdate,
}: UseChartConfigParams): UseChartConfigReturn {
  const [selectedMetricId, setSelectedMetricId] = useState<string>(metricId.toString());
  const [localStartYear, setLocalStartYear] = useState<string>(startYear);
  const [localEndYear, setLocalEndYear] = useState<string>(endYear);
  const [localYAxisMin, setLocalYAxisMin] = useState<string>(yAxisMin?.toString() || '');
  const [localYAxisMax, setLocalYAxisMax] = useState<string>(yAxisMax?.toString() || '');

  // 同步外部 props 变化
  useEffect(() => {
    setSelectedMetricId(metricId.toString());
  }, [metricId]);

  useEffect(() => {
    setLocalStartYear(startYear);
  }, [startYear]);

  useEffect(() => {
    setLocalEndYear(endYear);
  }, [endYear]);

  useEffect(() => {
    setLocalYAxisMin(yAxisMin?.toString() || '');
  }, [yAxisMin]);

  useEffect(() => {
    setLocalYAxisMax(yAxisMax?.toString() || '');
  }, [yAxisMax]);

  const saveConfig = (updates: {
    metricId?: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => {
    // 更新本地状态
    if (updates.metricId !== undefined) {
      setSelectedMetricId(updates.metricId.toString());
    }
    if (updates.startYear !== undefined) {
      setLocalStartYear(updates.startYear);
    }
    if (updates.endYear !== undefined) {
      setLocalEndYear(updates.endYear);
    }
    if (updates.yAxisMin !== undefined) {
      setLocalYAxisMin(updates.yAxisMin !== undefined && updates.yAxisMin !== null ? updates.yAxisMin.toString() : '');
    }
    if (updates.yAxisMax !== undefined) {
      setLocalYAxisMax(updates.yAxisMax !== undefined && updates.yAxisMax !== null ? updates.yAxisMax.toString() : '');
    }
    
    // 调用外部回调更新 Blot
    if (onConfigUpdate) {
      onConfigUpdate(updates);
    }
  };

  return {
    selectedMetricId,
    localStartYear,
    localEndYear,
    localYAxisMin,
    localYAxisMax,
    saveConfig,
  };
}

