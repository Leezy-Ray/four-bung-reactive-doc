'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import ReactECharts from 'echarts-for-react'; 
// 动态导入 ECharts 组件，确保只在客户端渲染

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

function ChartDataContent() {
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [selectedMetricId, setSelectedMetricId] = useState<string>('');
  const [chartData, setChartData] = useState<Record<string, ChartData> | null>(null);
  const [metricName, setMetricName] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [startYear, setStartYear] = useState<string>('2021');
  const [endYear, setEndYear] = useState<string>('2025');
  const [yAxisMin, setYAxisMin] = useState<string>('');
  const [yAxisMax, setYAxisMax] = useState<string>('');
  
  // 使用useRef存储allDailyData，确保在tooltip formatter中访问到正确的数据
  const allDailyDataRef = useRef<Record<string, Array<{ value: number; isOriginal: boolean } | null>>>({});
  
  const router = useRouter();
  const searchParams = useSearchParams();

  // 获取所有指标名称
  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const response = await fetch('/api/future-metric-mapping');
        if (!response.ok) {
          throw new Error('Failed to fetch metrics');
        }
        const result = await response.json();
        const data = result.data || result; // 处理不同的响应格式
        setMetrics(data);
        
        // 如果URL中有参数，设置为对应状态
        const metricIdFromParams = searchParams.get('metricId');
        const startYearFromParams = searchParams.get('startYear');
        const endYearFromParams = searchParams.get('endYear');
        
        // 设置年份范围
        if (startYearFromParams) {
          setStartYear(startYearFromParams);
        }
        if (endYearFromParams) {
          setEndYear(endYearFromParams);
        }
        
        // 设置指标ID
        if (metricIdFromParams && data.some((m: Metric) => m.id.toString() === metricIdFromParams)) {
          setSelectedMetricId(metricIdFromParams);
        } else if (data.length > 0) {
          // 默认选择第一个指标
          setSelectedMetricId(data[0].id.toString());
        }
      } catch (err) {
        setError('Failed to fetch metrics');
        console.error(err);
      }
    };

    fetchMetrics();
  }, [searchParams]);

  // 当选中的指标或年份范围改变时，获取图表数据
  useEffect(() => {
    if (!selectedMetricId) return;

    const fetchChartData = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const response = await fetch(`/api/chart-data?metricId=${selectedMetricId}&startYear=${startYear}&endYear=${endYear}`);
        if (!response.ok) {
          throw new Error('Failed to fetch chart data');
        }
        const data: ApiResponse = await response.json();
        setChartData(data.chartData);
        setMetricName(data.metricName);
        
        // 只有当URL参数与当前状态不匹配时才更新URL参数
        const currentMetricId = searchParams.get('metricId');
        const currentStartYear = searchParams.get('startYear');
        const currentEndYear = searchParams.get('endYear');
        
        if (currentMetricId !== selectedMetricId || 
            currentStartYear !== startYear || 
            currentEndYear !== endYear) {
          const newParams = new URLSearchParams(searchParams.toString());
          newParams.set('metricId', selectedMetricId);
          newParams.set('startYear', startYear);
          newParams.set('endYear', endYear);
          router.replace(`/chart-data?${newParams.toString()}`, { scroll: false });
        }
      } catch (err) {
        setError('Failed to fetch chart data');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchChartData();
  }, [selectedMetricId, startYear, endYear, searchParams, router]); 

  // 辅助函数：计算一年中的第几天
  const getDayOfYear = (month: number, day: number): number => {
    // 每个月的天数（非闰年）
    const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let dayOfYear = day;
    
    // 累加之前月份的天数
    for (let i = 0; i < month - 1; i++) {
      dayOfYear += daysInMonth[i];
    }
    
    // 返回0索引的天数
    return dayOfYear - 1;
  };
  
  // 生成合并图表的选项
  const chartOption = useMemo(() => {
    if (!chartData) return {};
    
    // 定义不同年份的颜色
    const colors = ['#5470C6', '#91CC75', '#FAC858', '#EE6666', '#73C0DE'];
    
    // 计算所有数据中的最大值和最小值用于Y轴范围
    let allValues: number[] = [];
    Object.values(chartData).forEach(yearData => {
      allValues = allValues.concat(yearData.values.filter(val => val !== null));
    });
    
    // 计算Y轴的默认最小值和最大值（取整到最近的100）
    let defaultYAxisMin = '';
    let defaultYAxisMax = '';
    
    if (allValues.length > 0) {
      const minValue = Math.min(...allValues);
      const maxValue = Math.max(...allValues);
      
      // 向下取整到最近的100
      defaultYAxisMin = Math.floor(minValue / 100) * 100 + '';
      // 向上取整到最近的100
      defaultYAxisMax = Math.ceil(maxValue / 100) * 100 + '';
    }
    
    // 如果用户没有设置Y轴范围，则使用计算出的默认值
    const yAxisMinValue = yAxisMin !== '' ? parseFloat(yAxisMin) : (defaultYAxisMin !== '' ? parseFloat(defaultYAxisMin) : null);
    const yAxisMaxValue = yAxisMax !== '' ? parseFloat(yAxisMax) : (defaultYAxisMax !== '' ? parseFloat(defaultYAxisMax) : null);
    
    // 重置allDailyDataRef
    allDailyDataRef.current = {};
    
    const detailedSeries = Object.entries(chartData).map(([year, data], index) => {
      // 直接使用每日数据
      // 创建一个包含所有日期数据的数组，按天组织
      // 假设一年最多366天（闰年）
      const dailyData = new Array(366).fill(null);
      
      // 将数据按天分组
      data.dates.forEach((date, idx) => {
        // 解析日期获取月和日
        const dateParts = date.split('-');
        const month = parseInt(dateParts[1]);
        const day = parseInt(dateParts[2]);
        
        // 计算一年中的第几天
        const dayOfYear = getDayOfYear(month, day);
        if (dayOfYear >= 0 && dayOfYear < 366) {
          dailyData[dayOfYear] = {
            value: data.values[idx],
            isOriginal: true // 标记为原始数据
          };
        }
      });
      
      // 找到该年最大有数据的日期索引
      let maxDataIndex = -1;
      for (let i = 0; i < dailyData.length; i++) {
        if (dailyData[i] !== null) {
          maxDataIndex = i;
        }
      }
      
      // 对于没有数据的日期，沿用前一天的值，但对于超过最大有数据日期的部分不沿用
      for (let i = 1; i < 366; i++) {
        // 如果超过该年最大有数据日期，则不沿用数据
        if (i > maxDataIndex) {
          // 对于超过最大有数据日期的部分，保持为null
          dailyData[i] = null;
        } else if (dailyData[i] === null && dailyData[i-1] !== null) {
          // 对于在最大有数据日期之前的部分，沿用前一天的值，但标记为沿用值
          dailyData[i] = {
            value: dailyData[i-1].value,
            isOriginal: false // 标记为沿用值
          };
        } else if (dailyData[i] === null) {
          // 如果是第一个值之前的空值，保持为null
          dailyData[i] = null;
        }
      }
      
      // 保存dailyData到全局数组
      allDailyDataRef.current[year] = dailyData;
      
      // 处理数据以适应ECharts的格式
      const processedData = dailyData.map(item => {
        if (item === null) return null;
        return item.value;
      });
      
      // 获取年份列表并排序
      const sortedYears = Object.keys(chartData).sort((a, b) => parseInt(b) - parseInt(a));
      
      // 设置最近两年的颜色：最新年为黑色，次新年为红色
      let lineColor = colors[index % colors.length]; // 默认颜色
      if (sortedYears.length >= 1 && year === sortedYears[0]) {
        lineColor = '#000000'; // 最新年份为黑色
      } else if (sortedYears.length >= 2 && year === sortedYears[1]) {
        lineColor = '#FF0000'; // 次新年份为红色
      }
      
      return {
        name: `${year} (日数据)`,
        type: 'line',
        data: processedData,
        smooth: true,
        color: lineColor,
        connectNulls: false,
        showSymbol: false, // 由于数据点太多，隐藏符号
        symbolSize: 6,
        lineStyle: {
          width: 2
        },
        // 启用大数据优化
        large: true,
        largeThreshold: 2000
      };
    });
    

    // 生成每日标签 (1月1日到12月31日)
    const dailyLabels: string[] = [];
    const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    for (let month = 0; month < 12; month++) {
      for (let day = 1; day <= daysInMonth[month]; day++) {
        dailyLabels.push(`${month + 1}-${day}`);
      }
    }
    
    return {
      title: {
        text: `${metricName} (${startYear}-${endYear})`,
        left: 'center'
      },
      tooltip: {
        trigger: 'axis',
        formatter: function (params: any) {
          // 获取当前日期索引
          const dateIndex = dailyLabels.indexOf(params[0].name);
          
          let result = params[0].name + '<br/>';
          params.forEach((param: any, index: number) => {
            // 从series name中提取年份 (移除" (日数据)"后缀)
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
          // 每30天显示一个标签以提高可读性
          interval: 29, // 每30天显示一个（0-indexed，所以是29）
          rotate: 45, // 旋转标签以避免重叠
          fontSize: 15
        }
      },
      yAxis: {
        type: 'value',
        min: yAxisMinValue,
        max: yAxisMaxValue
      },
      series: detailedSeries,
      // 优化大数据渲染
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
  }, [chartData,yAxisMin,yAxisMax]);
  if (loading && !chartData) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-3xl font-bold text-center text-gray-900 mb-8">Future Metric Data Charts</h1>
          <div className="text-center">Loading...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-3xl font-bold text-center text-gray-900 mb-8">Future Metric Data Charts</h1>
          <div className="text-center text-red-600">Error: {error}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-center text-gray-900 mb-8">Future Metric Data Charts</h1>
        
        <div className="mb-8 grid grid-cols-1 md:grid-cols-5 gap-4">
          <div>
            <label htmlFor="metric-select" className="block text-sm font-medium text-gray-700 mb-2">
              Select Metric:
            </label>
            <select
              id="metric-select"
              value={selectedMetricId}
              onChange={(e) => setSelectedMetricId(e.target.value)}
              className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
            >
              <option value="">Select a metric</option>
              {metrics.map((metric) => (
                <option key={metric.id} value={metric.id}>
                  {metric.metric_name}
                </option>
              ))}
            </select>
          </div>
          
          <div>
            <label htmlFor="start-year" className="block text-sm font-medium text-gray-700 mb-2">
              Start Year:
            </label>
            <input
              id="start-year"
              type="number"
              value={startYear}
              onChange={(e) => setStartYear(e.target.value)}
              className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
            />
          </div>
          
          <div>
            <label htmlFor="end-year" className="block text-sm font-medium text-gray-700 mb-2">
              End Year:
            </label>
            <input
              id="end-year"
              type="number"
              value={endYear}
              onChange={(e) => setEndYear(e.target.value)}
              className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
            />
          </div>
          
          <div>
            <label htmlFor="y-axis-min" className="block text-sm font-medium text-gray-700 mb-2">
              Y-Axis Min:
            </label>
            <input
              id="y-axis-min"
              type="number"
              value={yAxisMin}
              onChange={(e) => setYAxisMin(e.target.value)}
              placeholder="Auto"
              className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
            />
          </div>
          
          <div>
            <label htmlFor="y-axis-max" className="block text-sm font-medium text-gray-700 mb-2">
              Y-Axis Max:
            </label>
            <input
              id="y-axis-max"
              type="number"
              value={yAxisMax}
              onChange={(e) => setYAxisMax(e.target.value)}
              placeholder="Auto"
              className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm"
            />
          </div>
        </div>

        {chartData && (
          <div className="bg-white p-6 rounded-lg shadow-md">
            <ReactECharts 
              option={chartOption} 
              notMerge={true}
              style={{ height: 600 }} 
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function ChartDataPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-3xl font-bold text-center text-gray-900 mb-8">Future Metric Data Charts</h1>
          <div className="text-center">Loading...</div>
        </div>
      </div>
    }>
      <ChartDataContent />
    </Suspense>
  );
}