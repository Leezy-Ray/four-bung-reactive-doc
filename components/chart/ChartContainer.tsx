/**
 * 图表容器组件
 * 
 * 负责渲染 ECharts 图表和高度调整条
 */

'use client';

import ReactECharts from 'echarts-for-react';
import type { DailyDataItem } from '@/types/chart';

interface ChartContainerProps {
  chartOption: any;
  containerRef: React.RefObject<HTMLDivElement | null>;
  innerContainerRef: React.RefObject<HTMLDivElement | null>;
  containerReady: boolean;
  isInMultiColumn: boolean;
  height: string;
  localHeight: string | null;
  isResizing: boolean;
  onHeightUpdate?: (height: string) => void;
  onMouseDown: (e: React.MouseEvent) => void;
  handleChartEvents: (params: any) => void;
  onDelete?: () => void;
}

export function ChartContainer({
  chartOption,
  containerRef,
  innerContainerRef,
  containerReady,
  isInMultiColumn,
  height,
  localHeight,
  isResizing,
  onHeightUpdate,
  onMouseDown,
  handleChartEvents,
  onDelete,
}: ChartContainerProps) {
  return (
    <div 
      ref={containerRef}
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
      {/* 删除按钮 */}
      {onDelete && (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (window.confirm('确定要删除此图表吗？')) {
              onDelete();
            }
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{
            position: 'absolute',
            top: '8px',
            right: '8px',
            width: '24px',
            height: '24px',
            borderRadius: '50%',
            border: 'none',
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            color: 'white',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 300,
            fontSize: '16px',
            lineHeight: '1',
            transition: 'background-color 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.8)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
          }}
          title="删除图表"
          aria-label="删除图表"
        >
          ×
        </button>
      )}
      <div 
        ref={innerContainerRef}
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
      
      {onHeightUpdate && (
        <div
          onMouseDown={onMouseDown}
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
  );
}

