'use client';

import  { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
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
}

export default function ChartDataComponent({
  metricId,
  startYear = '2021',
  endYear = '2025',
  yAxisMin,
  yAxisMax,
  height = '400px',

  onHeightUpdate,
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
  }, [isResizing, , onHeightUpdate]);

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
        left: 'center'
      },
      tooltip: {
        trigger: 'axis',
        formatter: function (params: any) {
          const dateIndex = params[0].dataIndex;
          
          let result = (dailyLabels[dateIndex] || '') + '<br/>';
          params.forEach((param: any) => {
            const year = param.seriesName ? param.seriesName.replace(' (日数据)', '') : '';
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
        data: Object.keys(chartData).map(year => `${year} (日数据)`)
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
          }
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
  }, [chartData, localYAxisMin, localYAxisMax, metricName, localStartYear, localEndYear]);

  // 保存配置（在 MultiColumnLayout 中不需要，因为图表是独立的 Blot）
  // 配置更改会通过 ChartData 组件内部状态管理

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

  // 确保容器有明确的高度，避免 ECharts 报错
  // 如果没有 onHeightUpdate（在多列布局中），使用 100% 高度；否则使用固定高度
  const isInMultiColumn = !onHeightUpdate;
  const containerHeight = localHeight || height;
  const heightValue = isInMultiColumn 
    ? '100%' 
    : (typeof containerHeight === 'string' ? containerHeight : `${containerHeight}px`);

  return (
    <div className="relative" style={{ width: '100%', height: heightValue, minHeight: isInMultiColumn ? '100%' : heightValue, display: 'flex', flexDirection: 'column' }}>
    
        <div className="mb-2 flex justify-end">
          <button
            onClick={() => setShowConfig(!showConfig)}
            className="text-xs bg-blue-500 hover:bg-blue-600 text-white px-2 py-1 rounded"
          >
            {showConfig ? '隐藏配置' : '编辑配置'}
          </button>
        </div>
      
      
      {showConfig &&   (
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
              onClick={() => {
                // 配置更改会通过组件内部状态自动保存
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
  );
}
