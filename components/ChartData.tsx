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

  // 使用 resize 的 innerContainerRef，如果没有则使用 containerReady 的
  const mergedInnerContainerRef = resize.innerContainerRef || innerContainerRef;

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

  // 容器宽度跟踪
  const [containerWidth, setContainerWidth] = useState<number | undefined>(undefined);

  // 监听容器宽度变化
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateWidth = () => {
      if (container.clientWidth > 0) {
        setContainerWidth(container.clientWidth);
      }
    };

    // 初始设置
    updateWidth();

    // 使用 ResizeObserver 监听宽度变化
    const resizeObserver = new ResizeObserver(() => {
      updateWidth();
    });

    resizeObserver.observe(container);

    // 也监听窗口大小变化
    window.addEventListener('resize', updateWidth);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateWidth);
    };
  }, [containerRef, containerReady]);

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
      containerWidth,
    });
  }, [
    chartData,
    metricName,
    config.localStartYear,
    config.localEndYear,
    config.localYAxisMin,
    config.localYAxisMax,
    editing.editingField,
    containerWidth,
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
          onInsert={(configData) => {
            config.saveConfig({
              metricId: configData.metricId,
              startYear: configData.startYear,
              endYear: configData.endYear,
              yAxisMin: configData.yAxisMin,
              yAxisMax: configData.yAxisMax,
            });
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
