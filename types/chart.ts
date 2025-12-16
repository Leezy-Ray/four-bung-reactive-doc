/**
 * 图表相关类型定义
 */

export interface ChartData {
  dates: string[];
  values: number[];
}

export interface ApiResponse {
  metricId: string;
  metricName: string;
  chartData: Record<string, ChartData>;
  startYear: string;
  endYear: string;
}

export interface Metric {
  id: number;
  metric_name: string;
}

export interface ChartDataProps {
  metricId: number;
  startYear?: string;
  endYear?: string;
  yAxisMin?: number;
  yAxisMax?: number;
  height?: string;
  onHeightUpdate?: (height: string) => void;
  onConfigUpdate?: (config: {
    metricId?: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => void;
  onDelete?: () => void;
  chartDomNode?: HTMLElement; // 图表所在的 DOM 节点（用于拖拽功能）
}

export type EditingField = 'yAxisRange' | 'startYear' | 'endYear' | null;

export interface DailyDataItem {
  value: number;
  isOriginal: boolean;
}

