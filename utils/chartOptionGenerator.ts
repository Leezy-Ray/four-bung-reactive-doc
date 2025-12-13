/**
 * 图表配置生成工具
 * 
 * 负责生成 ECharts 图表配置选项
 */

import type { ChartData, DailyDataItem, EditingField } from '@/types/chart';
import { processChartData, generateDailyLabels, getMonthFirstDayIndices } from './chartDataProcessor';

interface GenerateChartOptionParams {
  chartData: Record<string, ChartData>;
  metricName: string;
  localStartYear: string;
  localEndYear: string;
  localYAxisMin: string;
  localYAxisMax: string;
  editingField: EditingField;
  allDailyDataRef: React.MutableRefObject<Record<string, Array<DailyDataItem | null>>>;
}

/**
 * 自动计算 Y 轴范围
 */
function calculateYAxisRange(chartData: Record<string, ChartData>): { min: string; max: string } {
  let allValues: number[] = [];
  Object.values(chartData).forEach(yearData => {
    const validValues = yearData.values.filter(val => val !== null && val !== undefined && !isNaN(val));
    allValues = allValues.concat(validValues);
  });
  
  let defaultYAxisMin = '';
  let defaultYAxisMax = '';
  
  if (allValues.length > 0) {
    const minValue = Math.min(...allValues);
    const maxValue = Math.max(...allValues);
    const range = maxValue - minValue;
    
    let step: number;
    let margin: number;
    
    const absMin = Math.abs(minValue);
    const absMax = Math.abs(maxValue);
    const absMaxValue = Math.max(absMin, absMax);
    
    if (range === 0) {
      if (absMaxValue === 0) {
        step = 0.1;
        margin = 0.1;
      } else if (absMaxValue < 0.01) {
        step = 0.001;
        margin = absMaxValue * 0.1;
      } else if (absMaxValue < 0.1) {
        step = 0.01;
        margin = absMaxValue * 0.1;
      } else if (absMaxValue < 1) {
        step = 0.1;
        margin = absMaxValue * 0.1;
      } else if (absMaxValue < 10) {
        step = 1;
        margin = absMaxValue * 0.1;
      } else if (absMaxValue < 100) {
        step = 10;
        margin = absMaxValue * 0.1;
      } else if (absMaxValue < 1000) {
        step = 100;
        margin = absMaxValue * 0.1;
      } else {
        step = 1000;
        margin = absMaxValue * 0.1;
      }
    } else {
      if (range < 0.01) {
        step = 0.001;
        margin = range * 0.1;
      } else if (range < 0.1) {
        step = 0.01;
        margin = range * 0.1;
      } else if (range < 1) {
        step = 0.1;
        margin = range * 0.1;
      } else if (range < 10) {
        step = 1;
        margin = range * 0.1;
      } else if (range < 100) {
        step = 10;
        margin = range * 0.1;
      } else if (range < 1000) {
        step = 100;
        margin = range * 0.1;
      } else {
        step = 1000;
        margin = range * 0.1;
      }
    }
    
    const minWithMargin = minValue - margin;
    const maxWithMargin = maxValue + margin;
    
    defaultYAxisMin = (Math.floor(minWithMargin / step) * step).toString();
    defaultYAxisMax = (Math.ceil(maxWithMargin / step) * step).toString();
  }
  
  return { min: defaultYAxisMin, max: defaultYAxisMax };
}

/**
 * 生成 ECharts 图表配置选项
 */
export function generateChartOption({
  chartData,
  metricName,
  localStartYear,
  localEndYear,
  localYAxisMin,
  localYAxisMax,
  editingField,
  allDailyDataRef,
}: GenerateChartOptionParams) {
  const colors = ['#5470C6', '#91CC75', '#FAC858', '#EE6666', '#73C0DE'];
  
  // 1. 计算 Y 轴范围
  const { min: defaultYAxisMin, max: defaultYAxisMax } = calculateYAxisRange(chartData);
  const yAxisMinValue = localYAxisMin !== '' ? parseFloat(localYAxisMin) : (defaultYAxisMin !== '' ? parseFloat(defaultYAxisMin) : null);
  const yAxisMaxValue = localYAxisMax !== '' ? parseFloat(localYAxisMax) : (defaultYAxisMax !== '' ? parseFloat(defaultYAxisMax) : null);
  
  // 2. 处理数据
  const allDailyData = processChartData(chartData);
  allDailyDataRef.current = allDailyData;
  
  // 3. 生成数据系列
  const sortedYears = Object.keys(chartData).sort((a, b) => parseInt(b) - parseInt(a));
  const detailedSeries = Object.entries(chartData).map(([year, data], index) => {
    const dailyData = allDailyData[year];
    const processedData = dailyData.map(item => {
      if (item === null) return null;
      return item.value;
    });
    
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
  
  // 4. 生成标签
  const dailyLabels = generateDailyLabels();
  const monthFirstDayIndices = getMonthFirstDayIndices();
  
  // 5. 返回配置
  return {
    // 取消动画效果，让图表直接绘制出来
    animation: false,
    grid: {
      left: '1%',
      right: '1%',
      top: '15%',
      bottom: '5%',
      containLabel: true
    },
    title: {
      text: `${metricName} `,
      left: 'center',
      textStyle: {
        cursor: 'pointer',
        color: '#333',
        fontSize: 16,
        overflow: 'break'
        // 移除固定宽度，让 ECharts 自动适应容器大小
      },
      triggerEvent: true,
      rich: {
        metric: {
          cursor: 'pointer',
          color: '#333'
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
      type: 'plain',
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      top: 'auto',
      data: Object.keys(chartData).map(year => `${year} `),
      itemGap: 1,
      textStyle: {
        fontSize: 12
      }
    },
    xAxis: {
      type: 'category',
      data: dailyLabels,
      axisLabel: {
        formatter: function (value: string, index: number) {
          const monthIndex = monthFirstDayIndices.indexOf(index);
          if (monthIndex !== -1) {
            return (monthIndex + 1).toString();
          }
          return '\n';
        },
        interval: function (index: number) {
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
    // dataZoom 初始配置，默认隐藏，通过 JS setOption 控制显示
    dataZoom: [
      {
        type: 'slider',
        show: false, // 初始隐藏，hover 时通过 setOption 显示
        start: 0,
        end: 100,
        showDetail: false,
        showDataShadow: false,
        filterMode: 'none',
        handleStyle: {
          color: '#3b82f6'
        },
        dataBackground: {
          lineStyle: {
            opacity: 0
          },
          areaStyle: {
            opacity: 0
          }
        },
        selectedDataBackground: {
          lineStyle: {
            opacity: 0
          },
          areaStyle: {
            opacity: 0
          }
        },
        borderColor: '#e5e7eb',
        fillerColor: 'rgba(59, 130, 246, 0.1)',
        handleIcon: 'path://M10.7,11.9v-1.3H9.3v1.3c-4.9,0.3-8.8,4.4-8.8,9.4c0,5,3.9,9.1,8.8,9.4v1.3h1.3v-1.3c4.9-0.3,8.8-4.4,8.8-9.4C19.5,16.3,15.6,12.2,10.7,11.9z M13.3,24.4H6.7V23.1h6.6V24.4z M13.3,19.6H6.7v-1.4h6.6V19.6z',
        handleSize: '80%',
        height: 15,
        bottom: 40
      }
    ]
  };
}

