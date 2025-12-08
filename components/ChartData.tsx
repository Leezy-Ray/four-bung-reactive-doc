'use client';

import  { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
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
  height?: string; // 图表高度

  onHeightUpdate?: (height: string) => void; // 高度更新回调
  onConfigUpdate?: (config: {
    metricId?: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => void; // 配置更新回调
}

export default function ChartDataComponent({
  metricId,
  startYear = '2021',
  endYear = '2025',
  yAxisMin,
  yAxisMax,
  height = '400px',

  onHeightUpdate,
  onConfigUpdate,
}: ChartDataProps) {
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [metricSearchQuery, setMetricSearchQuery] = useState('');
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
  const [editingField, setEditingField] = useState<'title' | 'yAxisRange' | 'startYear' | 'endYear' | null>(null);
  const [editInputValue, setEditInputValue] = useState<string>('');
  const [editYAxisMin, setEditYAxisMin] = useState<string>('');
  const [editYAxisMax, setEditYAxisMax] = useState<string>('');
  const minInputRef = useRef<HTMLInputElement>(null);
  const maxInputRef = useRef<HTMLInputElement>(null);
  const yearInputRef = useRef<HTMLInputElement>(null);
  const [dialogPosition, setDialogPosition] = useState({ top: 0, left: 0 });
  const dialogContainerRef = useRef<HTMLDivElement>(null);

  // 根据搜索关键词过滤指标
  const filteredMetrics = useMemo(() => {
    if (!metricSearchQuery.trim()) {
      return metrics;
    }
    // 将搜索关键词拆分成多个部分（按空格、下划线、中划线等分隔符）
    const queryParts = metricSearchQuery
      .toLowerCase()
      .trim()
      .split(/[\s_\-]+/)
      .filter(part => part.length > 0);
    
    if (queryParts.length === 0) {
      return metrics;
    }
    
    // 检查指标名称是否包含所有搜索部分（不要求连续）
    return metrics.filter(metric => {
      const metricNameLower = metric.metric_name.toLowerCase();
      return queryParts.every(part => metricNameLower.includes(part));
    });
  }, [metrics, metricSearchQuery]);
  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const innerContainerRef = useRef<HTMLDivElement>(null);
  const [localHeight, setLocalHeight] = useState<string | null>(null);
  const localHeightRef = useRef<string | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const [containerReady, setContainerReady] = useState(false);
  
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

  // 保存配置到 Blot
  const saveConfig = useCallback((updates: {
    metricId?: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => {
    if (onConfigUpdate) {
      onConfigUpdate(updates);
    }
  }, [onConfigUpdate]);

  // 同步外部传入的高度变化（当 height prop 更新时，清除本地状态）
  useEffect(() => {
    // 只在非拖拽状态下，且 height prop 确实变化时才清除本地状态
    if (!isResizing && localHeight && localHeight !== height) {
      setLocalHeight(null);
    }
  }, [height, isResizing, localHeight]);

  // 检查容器是否准备好的函数（在 ref 回调中调用）
  const checkContainerReady = useCallback(() => {
    // 如果已经准备好了，直接返回 true
    if (containerReady) {
      return true;
    }
    
    if (!containerRef.current || !innerContainerRef.current) {
      return false;
    }
    
    const outerHeight = containerRef.current.clientHeight || 0;
    const outerWidth = containerRef.current.clientWidth || 0;
    const innerHeight = innerContainerRef.current.clientHeight || 0;
    const innerWidth = innerContainerRef.current.clientWidth || 0;
    
    // 对于多列布局，高度可能为0或很小，但宽度应该有效
    // 对于独立图表，高度和宽度都应该有效
    const isInMultiColumn = !onHeightUpdate;
    const hasValidSize = isInMultiColumn
      ? (outerWidth > 0 && innerWidth > 0 && (outerHeight > 0 || innerHeight > 0))
      : (outerHeight > 0 && outerWidth > 0 && innerHeight > 0 && innerWidth > 0);
    
    if (hasValidSize) {
      setContainerReady(true);
      return true;
    }
    
    return false;
  }, [containerReady, onHeightUpdate]);
  
  // 使用 useLayoutEffect 在 DOM 更新后立即检查（同步执行）
  useLayoutEffect(() => {
    if (!chartData) {
      setContainerReady(false);
      return;
    }
    
    // 如果已经准备好了，不需要重复检查
    if (containerReady) {
      return;
    }
    
    let intervalId: NodeJS.Timeout | null = null;
    let rafId: number | null = null;
    
    // 延迟一帧检查，确保 DOM 已完全更新
    rafId = requestAnimationFrame(() => {
      rafId = null;
      
      // 再次检查是否已经准备好了（可能在 ref 回调中已经设置）
      const isReady = checkContainerReady();
      
      if (!isReady) {
        // 如果还没准备好，延迟再检查（最多检查20次）
        let checkCount = 0;
        const maxChecks = 20;
        intervalId = setInterval(() => {
          checkCount++;
          
          // 直接检查容器尺寸，不依赖 containerReady 状态（避免闭包问题）
          if (containerRef.current && innerContainerRef.current) {
            const outerHeight = containerRef.current.clientHeight || 0;
            const outerWidth = containerRef.current.clientWidth || 0;
            const innerHeight = innerContainerRef.current.clientHeight || 0;
            const innerWidth = innerContainerRef.current.clientWidth || 0;
            const isInMultiColumn = !onHeightUpdate;
            const hasValidSize = isInMultiColumn
              ? (outerWidth > 0 && innerWidth > 0 && (outerHeight > 0 || innerHeight > 0))
              : (outerHeight > 0 && outerWidth > 0 && innerHeight > 0 && innerWidth > 0);
            
            if (hasValidSize) {
              setContainerReady(true);
              clearInterval(intervalId!);
              intervalId = null;
              return;
            }
          }
          
          if (checkCount >= maxChecks) {
            // 强制设置，避免无限等待（在某些情况下，容器可能需要更长时间才能准备好）
            setContainerReady(true);
            clearInterval(intervalId!);
            intervalId = null;
          }
        }, 50);
      }
    });
    
    // 使用 ResizeObserver 监听尺寸变化
    if (!containerRef.current || !innerContainerRef.current) {
      return () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
        }
        if (intervalId) {
          clearInterval(intervalId);
        }
      };
    }
    
    const resizeObserver = new ResizeObserver(() => {
      checkContainerReady();
    });
    
    resizeObserver.observe(containerRef.current);
    resizeObserver.observe(innerContainerRef.current);
    
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      if (intervalId) {
        clearInterval(intervalId);
      }
      resizeObserver.disconnect();
    };
  }, [chartData, checkContainerReady, containerReady]);

  // 处理拖动调整高度
  useEffect(() => {
    if (!isResizing || !containerRef.current || !onHeightUpdate ) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;

      const containerRect = containerRef.current.getBoundingClientRect();
      const newHeight = e.clientY - containerRect.top;

      const minHeight = 100;
      const maxHeight = 2000;

      if (newHeight >= minHeight && newHeight <= maxHeight) {
        const newHeightStr = `${Math.round(newHeight)}px`;
        localHeightRef.current = newHeightStr;

        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
        }

        rafIdRef.current = requestAnimationFrame(() => {
          setLocalHeight(localHeightRef.current);
          rafIdRef.current = null;
        });
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      const finalHeight = localHeightRef.current;
      if (finalHeight && onHeightUpdate) {
        // 先更新本地状态，确保 UI 显示正确
        setLocalHeight(finalHeight);
        // 然后调用回调更新 DOM 和 Blot
        // 使用 setTimeout 确保状态更新后再调用回调
        setTimeout(() => {
          onHeightUpdate(finalHeight);
          // 回调完成后，等待容器准备好再清除本地状态
          let checkCount = 0;
          const maxChecks = 15; // 最多等待1.5秒
          const checkAndClear = () => {
            checkCount++;
            const outerHeight = containerRef.current?.clientHeight || 0;
            const outerWidth = containerRef.current?.clientWidth || 0;
            const innerHeight = innerContainerRef.current?.clientHeight || 0;
            const innerWidth = innerContainerRef.current?.clientWidth || 0;
            
            if (outerHeight > 0 && outerWidth > 0 && innerHeight > 0 && innerWidth > 0) {
              // 容器已准备好，可以安全清除本地状态
              setTimeout(() => {
                setLocalHeight(null);
              }, 50);
            } else if (checkCount < maxChecks) {
              // 容器还没准备好，继续等待
              setTimeout(checkAndClear, 100);
            } else {
              // 超过最大等待次数，强制清除（避免无限等待）
              setTimeout(() => {
                setLocalHeight(null);
              }, 50);
            }
          };
          // 延迟一下再检查，给DOM一些时间更新
          setTimeout(checkAndClear, 100);
        }, 0);
      } else {
        setLocalHeight(null);
      }
      localHeightRef.current = null;
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isResizing, onHeightUpdate]);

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
      // 确保正确处理所有数值，包括负数
      const validValues = yearData.values.filter(val => val !== null && val !== undefined && !isNaN(val));
      allValues = allValues.concat(validValues);
    });
    
    let defaultYAxisMin = '';
    let defaultYAxisMax = '';
    
    if (allValues.length > 0) {
      const minValue = Math.min(...allValues);
      const maxValue = Math.max(...allValues);
      
      // 对于负数，Math.floor 会向下取整（更小的值）
      // 例如：Math.floor(-3000 / 100) * 100 = Math.floor(-30) * 100 = -30 * 100 = -3000
      // 对于正数，Math.ceil 会向上取整（更大的值）
      // 例如：Math.ceil(500 / 100) * 100 = Math.ceil(5) * 100 = 5 * 100 = 500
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
        name: `${year} `,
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
    
    // 计算每月1号在dailyLabels中的索引位置
    const monthFirstDayIndices: number[] = [];
    let currentIndex = 0;
    for (let month = 0; month < 12; month++) {
      monthFirstDayIndices.push(currentIndex);
      currentIndex += daysInMonth[month];
    }
    
    return {
      title: {
        text: `${metricName} (${localStartYear}-${localEndYear})`,
        left: 'center',
        textStyle: {
          cursor: 'pointer',
          color: editingField === 'title' ? '#3b82f6' : '#333',
          fontSize: 16
        },
        triggerEvent: true,
        // 使用 rich text 使年份部分可单独点击
        rich: {
          metric: {
            cursor: 'pointer',
            color: editingField === 'title' ? '#3b82f6' : '#333'
          },
          year: {
            cursor: 'pointer',
            color: editingField === 'startYear' || editingField === 'endYear' ? '#3b82f6' : '#666',
            padding: [0, 4, 0, 4]
          }
        }
      },
      tooltip: {
        trigger: 'axis',
        formatter: function (params: any) {
          const dateIndex = params[0].dataIndex;
          
          let result = (dailyLabels[dateIndex] || '') + '<br/>';
          params.forEach((param: any) => {
            const year = param.seriesName ? param.seriesName.replace(' ', '') : '';
            if (year && allDailyDataRef.current[year] && dateIndex >= 0 && dateIndex < allDailyDataRef.current[year].length) {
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
        data: Object.keys(chartData).map(year => `${year} `)
      },
      xAxis: {
        type: 'category',
        data: dailyLabels,
        axisLabel: {
          formatter: function (value: string, index: number) {
            // 只显示每月1号的标签，显示为月份数字（1-12）
            const monthIndex = monthFirstDayIndices.indexOf(index);
            if (monthIndex !== -1) {
              return (monthIndex + 1).toString();
            }
            return '\n'; // 其他日期返回换行符，避免ECharts隐藏标签
          },
          interval: function (index: number) {
            // 只在每月1号的位置显示标签
            return monthFirstDayIndices.indexOf(index) !== -1;
          },
          fontSize: 15,
          showMinLabel: true,
          showMaxLabel: true
        }
      },
      yAxis: {
        type: 'value',
        min: yAxisMinValue,
        max: yAxisMaxValue,
        axisLabel: {
          formatter: function (value: number) {
            return value.toString();
          },
          color: editingField === 'yAxisRange' ? '#3b82f6' : '#666'
        },
        triggerEvent: true,
    
        nameLocation: 'middle',
        nameGap: 50,
        nameTextStyle: {
          cursor: 'pointer',
          color: editingField === 'yAxisRange' ? '#3b82f6' : '#666'
        }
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
  }, [chartData, localYAxisMin, localYAxisMax, metricName, localStartYear, localEndYear, editingField]);

  // 处理图表事件
  const handleChartEvents = useCallback((params: any) => {
    console.log('params', params);
    // 点击标题 - 打开配置面板（用于选择指标）
    if (params.componentType === 'title') {
      // 检查是否点击了年份部分（通过点击位置判断）
      const titleText = `${metricName} (${localStartYear}-${localEndYear})`;
      const yearStartIndex = titleText.indexOf('(');
      const yearEndIndex = titleText.indexOf(')');
      
      // 如果点击位置在年份范围内，编辑年份
      if (params.offsetX && yearStartIndex >= 0 && yearEndIndex >= 0) {
        // 简单判断：点击左半部分编辑起始年份，右半部分编辑结束年份
        const titleWidth = params.offsetX || 0;
        const titleCenter = titleWidth / 2;
        if (params.offsetX < titleCenter) {
          setEditingField('startYear');
          setEditInputValue(localStartYear);
        } else {
          setEditingField('endYear');
          setEditInputValue(localEndYear);
        }
      } else {
        // 点击指标名称部分，打开配置面板
        setShowConfig(true);
      }
      return;
    }
    // 点击 Y 轴标签 - 编辑 Y 轴范围（同时编辑最小值和最大值）
    if (params.componentType === 'yAxis') {
      const yAxisMin = localYAxisMin ? parseFloat(localYAxisMin) : undefined;
      const yAxisMax = localYAxisMax ? parseFloat(localYAxisMax) : undefined;
      
      // 设置编辑状态为 Y 轴范围，并加载当前的最小值和最大值
      setEditingField('yAxisRange');
      setEditYAxisMin(yAxisMin !== undefined ? yAxisMin.toString() : '');
      setEditYAxisMax(yAxisMax !== undefined ? yAxisMax.toString() : '');
      return;
    }
  }, [localYAxisMin, localYAxisMax, localStartYear, localEndYear, metricName]);

  // 确保容器有明确的高度，避免 ECharts 报错
  // 如果没有 onHeightUpdate（在多列布局中），使用 100% 高度；否则使用固定高度
  const isInMultiColumn = !onHeightUpdate;
  const containerHeight = localHeight || height;
  const heightValue = isInMultiColumn 
    ? '100%' 
    : (typeof containerHeight === 'string' ? containerHeight : `${containerHeight}px`);

  // 处理编辑输入框的保存
  const handleEditSave = useCallback(() => {
    if (editingField === 'yAxisRange') {
      const minValue = editYAxisMin ? parseFloat(editYAxisMin) : undefined;
      const maxValue = editYAxisMax ? parseFloat(editYAxisMax) : undefined;
      saveConfig({ 
        yAxisMin: minValue,
        yAxisMax: maxValue
      });
      setEditingField(null);
      setEditYAxisMin('');
      setEditYAxisMax('');
    } else if (editingField === 'startYear') {
      if (editInputValue) {
        saveConfig({ startYear: editInputValue });
      }
      setEditingField(null);
      setEditInputValue('');
    } else if (editingField === 'endYear') {
      if (editInputValue) {
        saveConfig({ endYear: editInputValue });
      }
      setEditingField(null);
      setEditInputValue('');
    }
  }, [editingField, editInputValue, editYAxisMin, editYAxisMax, saveConfig]);

  // 处理编辑输入框的取消
  const handleEditCancel = useCallback(() => {
    setEditingField(null);
    setEditInputValue('');
    setEditYAxisMin('');
    setEditYAxisMax('');
  }, []);

  // 使用原生事件监听器阻止 Quill 处理所有输入框的键盘事件
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      // 检查是否在任何输入框中
      const isInInput = 
        target.tagName === 'INPUT' || 
        target.tagName === 'TEXTAREA' ||
        // 检查是否在编辑对话框中
        (target.tagName === 'INPUT' && target.closest('.fixed') !== null) ||
        // 检查是否在配置面板中
        (target.tagName === 'INPUT' && target.closest('.mb-4.p-4.bg-gray-50') !== null) ||
        // 检查是否是特定的 ref 输入框
        target === minInputRef.current ||
        target === maxInputRef.current ||
        target === yearInputRef.current;
      
      if (isInInput) {
        // 阻止事件传播到 Quill
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInInput = 
        target.tagName === 'INPUT' || 
        target.tagName === 'TEXTAREA' ||
        (target.tagName === 'INPUT' && target.closest('.fixed') !== null) ||
        (target.tagName === 'INPUT' && target.closest('.mb-4.p-4.bg-gray-50') !== null) ||
        target === minInputRef.current ||
        target === maxInputRef.current ||
        target === yearInputRef.current;
      
      if (isInInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleInput = (e: Event) => {
      const target = e.target as HTMLElement;
      const isInInput = 
        target.tagName === 'INPUT' || 
        target.tagName === 'TEXTAREA' ||
        (target.tagName === 'INPUT' && target.closest('.fixed') !== null) ||
        (target.tagName === 'INPUT' && target.closest('.mb-4.p-4.bg-gray-50') !== null) ||
        target === minInputRef.current ||
        target === maxInputRef.current ||
        target === yearInputRef.current;
      
      if (isInInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    // 在捕获阶段添加事件监听器，确保在 Quill 之前处理
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('input', handleInput, true);

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('input', handleInput, true);
    };
  }, []);

  // 计算编辑对话框的位置
  useEffect(() => {
    if (editingField && dialogContainerRef.current) {
      if (editingField === 'yAxisRange') {
        // Y 轴编辑框居中屏幕
        setDialogPosition({
          top: window.innerHeight / 2,
          left: window.innerWidth / 2
        });
      } else {
        // 年份编辑框在顶部居中
        setDialogPosition({
          top: 20,
          left: window.innerWidth / 2
        });
      }
    }
  }, [editingField]);

  // 条件返回必须在所有 Hooks 之后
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

  // 编辑对话框内容
  const editDialogContent = editingField && (editingField === 'yAxisRange' || editingField === 'startYear' || editingField === 'endYear') ? (
    <div 
      className="fixed bg-white border-2 border-blue-500 rounded-lg shadow-lg p-3"
      style={{
        zIndex: 9999,
        top: `${dialogPosition.top}px`,
        left: `${dialogPosition.left}px`,
        transform: editingField === 'yAxisRange' ? 'translate(-50%, -50%)' : 'translateX(-50%)',
        minWidth: editingField === 'yAxisRange' ? '280px' : '200px'
      }}
    >
          {editingField === 'yAxisRange' ? (
            <>
           
              <div className="mb-3">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Y轴最大值:
                </label>
                <input
                  ref={maxInputRef}
                  type="text"
                  value={editYAxisMax}
                  onChange={(e) => {
                    const value = e.target.value;
                    // 允许空值、负号、小数点
                    if (value === '' || /^-?\d*\.?\d*$/.test(value)) {
                      setEditYAxisMax(value);
                    }
                  }}
                  onKeyDown={(e) => {
                    // 阻止事件冒泡到 Quill
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                    
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleEditSave();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      handleEditCancel();
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  onFocus={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  placeholder="自动"
                  className="block w-full rounded-md border-gray-300 shadow-sm text-sm mb-2"
                />
              </div>
              <div className="mb-3">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Y轴最小值:
                </label>
                <input
                  ref={minInputRef}
                  type="text"
                  value={editYAxisMin}
                  onChange={(e) => {
                    const value = e.target.value;
                    // 允许空值、负号、小数点
                    if (value === '' || /^-?\d*\.?\d*$/.test(value)) {
                      setEditYAxisMin(value);
                    }
                  }}
                  onKeyDown={(e) => {
                    // 阻止事件冒泡到 Quill
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                    
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleEditSave();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      handleEditCancel();
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  onFocus={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  autoFocus
                  placeholder="自动"
                  className="block w-full rounded-md border-gray-300 shadow-sm text-sm mb-2"
                />
              </div>
            </>
          ) : (
            <div className="mb-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {editingField === 'startYear' ? '起始年份:' : '结束年份:'}
              </label>
              <input
                ref={yearInputRef}
                type="text"
                value={editInputValue}
                onChange={(e) => {
                  const value = e.target.value;
                  // 只允许数字
                  if (value === '' || /^\d+$/.test(value)) {
                    setEditInputValue(value);
                  }
                }}
                onKeyDown={(e) => {
                  // 阻止事件冒泡到 Quill
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                  
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleEditSave();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    handleEditCancel();
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onFocus={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                autoFocus
                className="block w-full rounded-md border-gray-300 shadow-sm text-sm mb-2"
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleEditCancel();
              }}
              className="px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm"
            >
              取消
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleEditSave();
              }}
              className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-sm"
            >
              保存
            </button>
          </div>
        </div>
  ) : null;

  return (
    <>
      {/* 使用 Portal 将编辑对话框渲染到 body，避免 Quill 干扰 */}
      {typeof window !== 'undefined' && editDialogContent && createPortal(
        editDialogContent,
        document.body
      )}
      
      <div 
        ref={dialogContainerRef}
        className="relative" 
        style={{ width: '100%', height: heightValue, minHeight: isInMultiColumn ? '100%' : heightValue, display: 'flex', flexDirection: 'column' }}
      >
      {showConfig &&   (
        <div className="mb-4 p-4 bg-gray-50 rounded-lg border">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                指标:
              </label>
              <div className="relative mb-2">
                <input
                  type="text"
                  value={metricSearchQuery}
                  onChange={(e) => setMetricSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    // 阻止事件冒泡到 Quill
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  onKeyUp={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  onKeyPress={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  onFocus={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      e.nativeEvent.stopImmediatePropagation();
                    }
                  }}
                  placeholder="搜索指标..."
                  className="block w-full pl-8 pr-8 rounded-md border-gray-300 shadow-sm text-sm"
                  style={{ paddingTop: '6px', paddingBottom: '6px' }}
                />
                <span
                  className="absolute left-2 top-1/2 transform -translate-y-1/2 text-gray-400 text-sm"
                  style={{ pointerEvents: 'none' }}
                >
                  🔍
                </span>
                {metricSearchQuery && (
                  <button
                    onClick={() => setMetricSearchQuery('')}
                    className="absolute right-2 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 text-lg leading-none"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, width: '20px', height: '20px' }}
                  >
                    ×
                  </button>
                )}
              </div>
              <select
                value={selectedMetricId}
                onChange={(e) => {
                  const newMetricId = e.target.value;
                  setSelectedMetricId(newMetricId);
                  if (newMetricId) {
                    saveConfig({ metricId: parseInt(newMetricId) });
                  }
                }}
                className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
              >
                <option value="">选择指标</option>
                {filteredMetrics.length > 0 ? (
                  filteredMetrics.map((metric) => (
                    <option key={metric.id} value={metric.id}>
                      {metric.metric_name}
                    </option>
                  ))
                ) : (
                  <option value="" disabled>
                    {metricSearchQuery ? '未找到匹配的指标' : '暂无指标'}
                  </option>
                )}
              </select>
              {metricSearchQuery && (
                <div className="mt-1 text-xs text-gray-500">
                  找到 {filteredMetrics.length} 个匹配的指标
                </div>
              )}
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                起始年份:
              </label>
              <input
                type="text"
                value={localStartYear}
                onChange={(e) => {
                  const value = e.target.value;
                  // 只允许数字
                  if (value === '' || /^\d+$/.test(value)) {
                    setLocalStartYear(value);
                  }
                }}
                onKeyDown={(e) => {
                  // 阻止事件冒泡到 Quill
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onKeyUp={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onKeyPress={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onFocus={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onBlur={() => {
                  if (localStartYear) {
                    saveConfig({ startYear: localStartYear });
                  }
                }}
                className="block w-full rounded-md border-gray-300 shadow-sm text-sm"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                结束年份:
              </label>
              <input
                type="text"
                value={localEndYear}
                onChange={(e) => {
                  const value = e.target.value;
                  // 只允许数字
                  if (value === '' || /^\d+$/.test(value)) {
                    setLocalEndYear(value);
                  }
                }}
                onKeyDown={(e) => {
                  // 阻止事件冒泡到 Quill
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onKeyUp={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onKeyPress={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onFocus={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    e.nativeEvent.stopImmediatePropagation();
                  }
                }}
                onBlur={() => {
                  if (localEndYear) {
                    saveConfig({ endYear: localEndYear });
                  }
                }}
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
              onClick={() => {
                // 保存所有配置
                saveConfig({
                  metricId: selectedMetricId ? parseInt(selectedMetricId) : undefined,
                  startYear: localStartYear,
                  endYear: localEndYear,
                  yAxisMin: localYAxisMin ? parseFloat(localYAxisMin) : undefined,
                  yAxisMax: localYAxisMax ? parseFloat(localYAxisMax) : undefined,
                });
                setShowConfig(false);
              }}
              className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-sm"
            >
              保存
            </button>
          </div>
        </div>
      )}

      {chartData && (
        <div 
          ref={(el) => {
            containerRef.current = el;
            // 当两个 ref 都设置好后，检查容器尺寸
            if (el && innerContainerRef.current) {
              requestAnimationFrame(() => {
                checkContainerReady();
              });
            }
          }}
          className="bg-white p-4 rounded-lg shadow" 
          style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            overflow: 'hidden',
            position: 'relative',
            width: '100%',
            height: isInMultiColumn ? '100%' : (localHeight || height),
            minHeight: isInMultiColumn ? '100%' : (localHeight || height),
          }}
        >
          <div 
            ref={(el) => {
              innerContainerRef.current = el;
              // 当两个 ref 都设置好后，检查容器尺寸
              if (el && containerRef.current) {
                requestAnimationFrame(() => {
                  checkContainerReady();
                });
              }
            }}
            style={{ flex: 1, minHeight: 200, width: '100%', position: 'relative', overflow: 'hidden' }}
          >
            {containerReady && containerRef.current && innerContainerRef.current && 
             containerRef.current.clientHeight > 0 && containerRef.current.clientWidth > 0 &&
             innerContainerRef.current.clientHeight > 0 && innerContainerRef.current.clientWidth > 0 ? (
              <ReactECharts 
                option={chartOption} 
                notMerge={true}
                style={{ height: '100%', width: '100%', minHeight: '200px' }}
                onEvents={{
                  click: handleChartEvents
                }}
              />
            ) : (
              <div style={{ padding: '20px', textAlign: 'center', color: '#999' }}>
                等待容器准备...
                <br />
                <small>
                  {containerRef.current?.clientHeight || 0} x {containerRef.current?.clientWidth || 0} 
                  {' / '}
                  {innerContainerRef.current?.clientHeight || 0} x {innerContainerRef.current?.clientWidth || 0}
                </small>
              </div>
            )}
          </div>
          { onHeightUpdate && (
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsResizing(true);
                localHeightRef.current = height;
              }}
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: '8px',
                cursor: 'row-resize',
                backgroundColor: isResizing ? '#3b82f6' : 'transparent',
                transition: 'background-color 0.2s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 200,
              }}
              onMouseEnter={(e) => {
                if (!isResizing) {
                  e.currentTarget.style.backgroundColor = '#e5e7eb';
                }
              }}
              onMouseLeave={(e) => {
                if (!isResizing) {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }
              }}
            >
              <div
                style={{
                  width: '40px',
                  height: '3px',
                  backgroundColor: isResizing ? '#3b82f6' : '#9ca3af',
                  borderRadius: '2px',
                  transition: 'background-color 0.2s',
                }}
              />
            </div>
          )}
        </div>
      )}
      </div>
    </>
  );
}
