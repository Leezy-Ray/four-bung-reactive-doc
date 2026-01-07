/**
 * 图表数据组件（主组件）
 * 
 * 整合所有功能模块，提供完整的图表展示和编辑功能
 */

'use client';

import { useState, useMemo, useCallback, useRef, useEffect, memo } from 'react';
import ChartConfigDialog from './ChartConfigDialog';
import { ChartContainer } from './chart/ChartContainer';
import { ChartEditDialog } from './chart/ChartEditDialog';
import { useChartData } from '@/hooks/useChartData';
import { useChartConfig } from '@/hooks/useChartConfig';
import { useContainerReady } from '@/hooks/useContainerReady';
import { useChartResize } from '@/hooks/useChartResize';
import { useChartEditing } from '@/hooks/useChartEditing';
import { useQuillEventBlocker } from '@/hooks/useQuillEventBlocker';
import { generateChartOption } from '@/utils/chartOptionGenerator';
import type { ChartDataProps } from '@/types/chart';
import type { DailyDataItem } from '@/types/chart';

function ChartDataComponent({
  metricId,
  startYear = '2021',
  endYear = '2025',
  yAxisMin,
  yAxisMax,
  height = '400px',
  onHeightUpdate,
  onConfigUpdate,
  onDelete,
  chartDomNode,
}: ChartDataProps) {
  // UI 状态
  const [showConfigDialog, setShowConfigDialog] = useState(false);
  
  // 数据获取
  const config = useChartConfig({
    metricId,
    startYear,
    endYear,
    yAxisMin,
    yAxisMax,
    onConfigUpdate,
  });
  
  const { chartData, metricName, loading, error } = useChartData({
    metricId: config.selectedMetricId,
    startYear: config.localStartYear,
    endYear: config.localEndYear,
  });

  // 容器准备检查
  const { containerRef, innerContainerRef, containerReady, checkContainerReady } = useContainerReady({
    chartData,
    onHeightUpdate,
  });

  // 高度调整
  const resize = useChartResize({
    height,
    onHeightUpdate,
    containerRef: containerRef as React.RefObject<HTMLDivElement | null>,
  });

  // 使用 containerReady 的 innerContainerRef（它总是被正确赋值），如果不存在才使用 resize 的
  // 注意：resize.innerContainerRef 可能永远是 null，因为 useChartResize 中的 innerContainerRef 从未被使用
  const mergedInnerContainerRef = innerContainerRef || resize.innerContainerRef;

  // 编辑功能
  const editing = useChartEditing({
    localYAxisMin: config.localYAxisMin,
    localYAxisMax: config.localYAxisMax,
    localStartYear: config.localStartYear,
    localEndYear: config.localEndYear,
    saveConfig: config.saveConfig,
  });

  // Quill 事件阻止
  useQuillEventBlocker({
    minInputRef: editing.minInputRef,
    maxInputRef: editing.maxInputRef,
    yearInputRef: editing.yearInputRef,
  });

  // 数据引用（用于 tooltip formatter）
  const allDailyDataRef = useRef<Record<string, Array<DailyDataItem | null>>>({});

  // 移除容器宽度跟踪 - 让 ECharts 自动适应容器大小

  // 生成图表配置
  const chartOption = useMemo(() => {
    if (!chartData) return {};

    return generateChartOption({
      chartData,
      metricName,
      localStartYear: config.localStartYear,
      localEndYear: config.localEndYear,
      localYAxisMin: config.localYAxisMin,
      localYAxisMax: config.localYAxisMax,
      editingField: editing.editingField,
      allDailyDataRef,
      // 移除 containerWidth，让 ECharts 自动适应容器大小
    });
  }, [
    chartData,
    metricName,
    config.localStartYear,
    config.localEndYear,
    config.localYAxisMin,
    config.localYAxisMax,
    editing.editingField,
  ]);

  // 稳定 editing 方法的引用
  const startEditingYearRef = useRef(editing.startEditingYear);
  const startEditingYAxisRef = useRef(editing.startEditingYAxis);
  
  useEffect(() => {
    startEditingYearRef.current = editing.startEditingYear;
    startEditingYAxisRef.current = editing.startEditingYAxis;
  }, [editing.startEditingYear, editing.startEditingYAxis]);

  // 处理图表事件 - 使用 ref 来避免依赖 editing 对象
  const handleChartEvents = useCallback((params: any) => {
    if (params.componentType === 'title') {
      const titleText = `${metricName} (${config.localStartYear}-${config.localEndYear})`;
      const yearStartIndex = titleText.indexOf('(');
      const yearEndIndex = titleText.indexOf(')');
      
      if (params.offsetX && yearStartIndex >= 0 && yearEndIndex >= 0) {
        const titleWidth = params.offsetX || 0;
        const titleCenter = titleWidth / 2;
        if (params.offsetX < titleCenter) {
          startEditingYearRef.current('startYear');
        } else {
          startEditingYearRef.current('endYear');
        }
      } else {
        setShowConfigDialog(true);
      }
      return;
    }
    
    if (params.componentType === 'yAxis') {
      startEditingYAxisRef.current();
      return;
    }
  }, [metricName, config.localStartYear, config.localEndYear]);

  // 处理高度调整
  const handleResizeMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    resize.setIsResizing(true);
  }, [resize]);

  // 计算容器高度
  const isInMultiColumn = !onHeightUpdate;
  const containerHeight = resize.localHeight || height;
  const heightValue = isInMultiColumn 
    ? '100%' 
    : (typeof containerHeight === 'string' ? containerHeight : `${containerHeight}px`);

  // 条件返回：加载状态
  if (loading && !chartData) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  // 条件返回：错误状态
  if (error) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-red-500">错误: {error}</div>
      </div>
    );
  }

  return (
    <>
      {/* 编辑对话框 */}
      <ChartEditDialog
        editingField={editing.editingField}
        editInputValue={editing.editInputValue}
        editYAxisMin={editing.editYAxisMin}
        editYAxisMax={editing.editYAxisMax}
        dialogPosition={editing.dialogPosition}
        minInputRef={editing.minInputRef as React.RefObject<HTMLInputElement | null>}
        maxInputRef={editing.maxInputRef as React.RefObject<HTMLInputElement | null>}
        yearInputRef={editing.yearInputRef as React.RefObject<HTMLInputElement | null>}
        setEditInputValue={editing.setEditInputValue}
        setEditYAxisMin={editing.setEditYAxisMin}
        setEditYAxisMax={editing.setEditYAxisMax}
        handleEditSave={editing.handleEditSave}
        handleEditCancel={editing.handleEditCancel}
      />

      {/* 主容器 */}
      <div 
        ref={editing.dialogContainerRef}
        className="relative" 
        style={{ width: '100%', height: heightValue, minHeight: isInMultiColumn ? '100%' : heightValue, display: 'flex', flexDirection: 'column' }}
      >
        {/* 配置对话框 */}
        <ChartConfigDialog
          open={showConfigDialog}
          onClose={() => setShowConfigDialog(false)}
          onInsertMultiple={(configData) => {
            // 只使用第一个指标（因为这是单个图表的配置对话框）
            if (configData.metricIds.length > 0) {
              config.saveConfig({
                metricId: configData.metricIds[0],
                startYear: configData.startYear,
                endYear: configData.endYear,
                yAxisMin: configData.yAxisMin,
                yAxisMax: configData.yAxisMax,
              });
            }
            setShowConfigDialog(false);
          }}
          centerMode={true}
        />

        {/* 图表容器 */}
      {chartData && (
          <ChartContainer
            chartOption={chartOption}
            containerRef={containerRef as React.RefObject<HTMLDivElement | null>}
            innerContainerRef={mergedInnerContainerRef as React.RefObject<HTMLDivElement | null>}
            containerReady={containerReady}
            isInMultiColumn={isInMultiColumn}
            height={height}
            localHeight={resize.localHeight}
            isResizing={resize.isResizing}
            onHeightUpdate={onHeightUpdate}
            onMouseDown={handleResizeMouseDown}
            handleChartEvents={handleChartEvents}
            onDelete={onDelete}
            chartConfig={{
              metricId: parseInt(config.selectedMetricId, 10),
              startYear: config.localStartYear,
              endYear: config.localEndYear,
              yAxisMin: config.localYAxisMin ? parseFloat(config.localYAxisMin) : undefined,
              yAxisMax: config.localYAxisMax ? parseFloat(config.localYAxisMax) : undefined,
              height: height,
            }}
            chartDomNode={chartDomNode}
          />
      )}
      </div>
    </>
  );
}

// 使用 React.memo 优化，避免不必要的重新渲染
export default memo(ChartDataComponent, (prevProps, nextProps) => {
  // 自定义比较函数，只有当关键 props 改变时才重新渲染
  return (
    prevProps.metricId === nextProps.metricId &&
    prevProps.startYear === nextProps.startYear &&
    prevProps.endYear === nextProps.endYear &&
    prevProps.yAxisMin === nextProps.yAxisMin &&
    prevProps.yAxisMax === nextProps.yAxisMax &&
    prevProps.height === nextProps.height
  );
});
