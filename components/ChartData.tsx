'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';

interface ChartData {
  dates: string[];
  values: number[];
}

interface ApiResponse {
  metricId: string;
  metricName: string;
  chartData: Record<string, ChartData>;
  startYear: string;
  endYear: string;
}

interface Metric {
  id: number;
  metric_name: string;
}

interface ChartDataProps {
  metricId: number;
  startYear?: string;
  endYear?: string;
  yAxisMin?: number;
  yAxisMax?: number;
  width?: string;
  height?: string;
  onConfigChange?: (config: {
    metricId: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
    width?: string;
    height?: string;
  }) => void;
  editable?: boolean; // 是否可编辑参数
}

export default function ChartDataComponent({
  metricId,
  startYear = '2021',
  endYear = '2025',
  yAxisMin,
  yAxisMax,
  width = '100%',
  height = '600px',
  onConfigChange,
  editable = false
}: ChartDataProps) {
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [selectedMetricId, setSelectedMetricId] = useState<string>(metricId.toString());
  const [chartData, setChartData] = useState<Record<string, ChartData> | null>(null);
  const [metricName, setMetricName] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [localStartYear, setLocalStartYear] = useState<string>(startYear);
  const [localEndYear, setLocalEndYear] = useState<string>(endYear);
  const [localYAxisMin, setLocalYAxisMin] = useState<string>(yAxisMin?.toString() || '');
  const [localYAxisMax, setLocalYAxisMax] = useState<string>(yAxisMax?.toString() || '');
  const [showConfig, setShowConfig] = useState(false);
  
  // 使用useRef存储allDailyData，确保在tooltip formatter中访问到正确的数据
  const allDailyDataRef = useRef<Record<string, Array<{ value: number; isOriginal: boolean } | null>>>({});

  // 获取所有指标名称
  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const response = await fetch('/api/future-metric-mapping');
        if (!response.ok) {
          throw new Error('Failed to fetch metrics');
        }
        const result = await response.json();
        const data = result.data || result;
        setMetrics(data);
      } catch (err) {
        console.error('Failed to fetch metrics:', err);
      }
    };

    fetchMetrics();
  }, []);

  // 当选中的指标或年份范围改变时，获取图表数据
  useEffect(() => {
    if (!selectedMetricId) return;

    const fetchChartData = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const response = await fetch(`/api/chart-data?metricId=${selectedMetricId}&startYear=${localStartYear}&endYear=${localEndYear}`);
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
  }, [selectedMetricId, localStartYear, localEndYear]);

  // 同步外部传入的参数
  useEffect(() => {
    setSelectedMetricId(metricId.toString());
    setLocalStartYear(startYear);
    setLocalEndYear(endYear);
    setLocalYAxisMin(yAxisMin?.toString() || '');
    setLocalYAxisMax(yAxisMax?.toString() || '');
  }, [metricId, startYear, endYear, yAxisMin, yAxisMax]);

  // 辅助函数：计算一年中的第几天
  const getDayOfYear = (month: number, day: number): number => {
    const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let dayOfYear = day;
    
    for (let i = 0; i < month - 1; i++) {
      dayOfYear += daysInMonth[i];
    }
    
    return dayOfYear - 1;
  };
  
  // 生成合并图表的选项
  const chartOption = useMemo(() => {
    if (!chartData) return {};
    
    const colors = ['#5470C6', '#91CC75', '#FAC858', '#EE6666', '#73C0DE'];
    
    let allValues: number[] = [];
    Object.values(chartData).forEach(yearData => {
      allValues = allValues.concat(yearData.values.filter(val => val !== null));
    });
    
    let defaultYAxisMin = '';
    let defaultYAxisMax = '';
    
    if (allValues.length > 0) {
      const minValue = Math.min(...allValues);
      const maxValue = Math.max(...allValues);
      
      defaultYAxisMin = Math.floor(minValue / 100) * 100 + '';
      defaultYAxisMax = Math.ceil(maxValue / 100) * 100 + '';
    }
    
    const yAxisMinValue = localYAxisMin !== '' ? parseFloat(localYAxisMin) : (defaultYAxisMin !== '' ? parseFloat(defaultYAxisMin) : null);
    const yAxisMaxValue = localYAxisMax !== '' ? parseFloat(localYAxisMax) : (defaultYAxisMax !== '' ? parseFloat(defaultYAxisMax) : null);
    
    allDailyDataRef.current = {};
    
    const detailedSeries = Object.entries(chartData).map(([year, data], index) => {
      const dailyData = new Array(366).fill(null);
      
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
      
      let maxDataIndex = -1;
      for (let i = 0; i < dailyData.length; i++) {
        if (dailyData[i] !== null) {
          maxDataIndex = i;
        }
      }
      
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
      
      allDailyDataRef.current[year] = dailyData;
      
      const processedData = dailyData.map(item => {
        if (item === null) return null;
        return item.value;
      });
      
      const sortedYears = Object.keys(chartData).sort((a, b) => parseInt(b) - parseInt(a));
      
      let lineColor = colors[index % colors.length];
      if (sortedYears.length >= 1 && year === sortedYears[0]) {
        lineColor = '#000000';
      } else if (sortedYears.length >= 2 && year === sortedYears[1]) {
        lineColor = '#FF0000';
      }
      
      return {
        name: `${year} (日数据)`,
        type: 'line',
        data: processedData,
        smooth: true,
        color: lineColor,
        connectNulls: false,
        showSymbol: false,
        symbolSize: 6,
        lineStyle: {
          width: 2
        },
        large: true,
        largeThreshold: 2000
      };
    });
    
    const dailyLabels: string[] = [];
    const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (let month = 0; month < 12; month++) {
      for (let day = 1; day <= daysInMonth[month]; day++) {
        dailyLabels.push(`${month + 1}-${day}`);
      }
    }
    
    return {
      title: {
        text: `${metricName} (${localStartYear}-${localEndYear})`,
        left: 'center'
      },
      tooltip: {
        trigger: 'axis',
        formatter: function (params: any) {
          const dateIndex = dailyLabels.indexOf(params[0].name);
          
          let result = params[0].name + '<br/>';
          params.forEach((param: any) => {
            const year = param.seriesName ? param.seriesName.replace(' (日数据)', '') : '';
            if (year && allDailyDataRef.current[year] && dateIndex >= 0) {
              const originalData = allDailyDataRef.current[year][dateIndex];
              if (originalData !== null) {
                if (!originalData.isOriginal) {
                  result += param.marker + param.seriesName + ': ' + param.value + ' (沿用值)<br/>';
                } else {
                  result += param.marker + param.seriesName + ': ' + param.value + '<br/>';
                }
              } else {
                result += param.marker + param.seriesName + ': 无数据<br/>';
              }
            } else {
              result += param.marker + param.seriesName + ': ' + param.value + '<br/>';
            }
          });
          return result;
        }
      },
      legend: {
        type: 'scroll',
        orient: 'vertical',
        right: 10,
        top: 20,
        bottom: 20,
        data: Object.keys(chartData).map(year => `${year} (日数据)`)
      },
      xAxis: {
        type: 'category',
        data: dailyLabels,
        axisLabel: {
          interval: 29,
          rotate: 45,
          fontSize: 15
        }
      },
      yAxis: {
        type: 'value',
        min: yAxisMinValue,
        max: yAxisMaxValue
      },
      series: detailedSeries,
      dataZoom: [
        {
          type: 'inside',
          start: 0,
          end: 100
        },
        {
          start: 0,
          end: 100
        }
      ]
    };
  }, [chartData, localYAxisMin, localYAxisMax, metricName, localStartYear, localEndYear]);

  // 保存配置
  const handleSaveConfig = () => {
    if (onConfigChange) {
      onConfigChange({
        metricId: parseInt(selectedMetricId),
        startYear: localStartYear,
        endYear: localEndYear,
        yAxisMin: localYAxisMin ? parseFloat(localYAxisMin) : undefined,
        yAxisMax: localYAxisMax ? parseFloat(localYAxisMax) : undefined,
        width,
        height
      });
    }
    setShowConfig(false);
  };

  if (loading && !chartData) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-red-500">错误: {error}</div>
      </div>
    );
  }

  return (
    <div className="relative" style={{ width, height: editable ? 'auto' : height }}>
      {editable && (
        <div className="mb-2 flex justify-end">
          <button
            onClick={() => setShowConfig(!showConfig)}
            className="text-xs bg-blue-500 hover:bg-blue-600 text-white px-2 py-1 rounded"
          >
            {showConfig ? '隐藏配置' : '编辑配置'}
          </button>
        </div>
      )}
      
      {showConfig && editable && (
        <div className="mb-4 p-4 bg-gray-50 rounded-lg border">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                指标:
              </label>
              <select
                value={selectedMetricId}
                onChange={(e) => setSelectedMetricId(e.target.value)}
                className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
              >
                <option value="">选择指标</option>
                {metrics.map((metric) => (
                  <option key={metric.id} value={metric.id}>
                    {metric.metric_name}
                  </option>
                ))}
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                起始年份:
              </label>
              <input
                type="number"
                value={localStartYear}
                onChange={(e) => setLocalStartYear(e.target.value)}
                className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                结束年份:
              </label>
              <input
                type="number"
                value={localEndYear}
                onChange={(e) => setLocalEndYear(e.target.value)}
                className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Y轴最小值:
              </label>
              <input
                type="number"
                value={localYAxisMin}
                onChange={(e) => setLocalYAxisMin(e.target.value)}
                placeholder="自动"
                className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Y轴最大值:
              </label>
              <input
                type="number"
                value={localYAxisMax}
                onChange={(e) => setLocalYAxisMax(e.target.value)}
                placeholder="自动"
                className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
              />
            </div>
          </div>
          
          <div className="mt-4 flex justify-end space-x-2">
            <button
              onClick={() => setShowConfig(false)}
              className="px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm"
            >
              取消
            </button>
            <button
              onClick={handleSaveConfig}
              className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-sm"
            >
              保存
            </button>
          </div>
        </div>
      )}

      {chartData && (
        <div className="bg-white p-4 rounded-lg shadow">
          <ReactECharts 
            option={chartOption} 
            notMerge={true}
            style={{ height: height || '600px', width: '100%' }} 
          />
        </div>
      )}
    </div>
  );
}
