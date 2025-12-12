/**
 * 图表容器组件
 * 
 * 负责渲染 ECharts 图表和高度调整条
 */

'use client';

import { useState, useRef, useCallback, useEffect, memo } from 'react';
import ReactECharts from 'echarts-for-react';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';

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

function ChartContainerComponent({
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
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const echartsRef = useRef<any>(null);


  // 监听容器大小变化，触发重绘
  useEffect(() => {
    if (!echartsRef.current) return;

    const echartsInstance = echartsRef.current.getEchartsInstance();
    if (!echartsInstance) return;

    // 当容器大小改变时，让 ECharts 自动重绘
    const handleResize = () => {
      echartsInstance.resize();
    };

    // 使用 ResizeObserver 监听容器大小变化
    const resizeObserver = new ResizeObserver(handleResize);
    if (innerContainerRef.current) {
      resizeObserver.observe(innerContainerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  // 更新 slider 显示状态（必须通过 ECharts API，因为 slider 是 canvas 渲染的）
  const updateSliderVisibility = useCallback((show: boolean) => {
    if (!echartsRef.current) return;
    
    const echartsInstance = echartsRef.current.getEchartsInstance();
    if (!echartsInstance) return;

    echartsInstance.setOption({
      dataZoom: [{
        show: show
      }]
    }, { 
      notMerge: false,
      lazyUpdate: true,
      silent: true
    });
  }, []);

  return (
    <div 
      ref={containerRef}
      className="chart-container bg-white p-4 rounded-lg shadow" 
      style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        overflow: 'hidden',
        position: 'relative',
        width: '100%',
        height: isInMultiColumn ? '100%' : (localHeight || height),
        minHeight: isInMultiColumn ? '100%' : (localHeight || height),
      }}
      onMouseEnter={(e) => {
        e.stopPropagation();
        updateSliderVisibility(true);
      }}
      onMouseLeave={(e) => {
        e.stopPropagation();
        updateSliderVisibility(false);
      }}
    >
      {/* 删除按钮 */}
      {onDelete && (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setShowDeleteConfirm(true);
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="chart-delete-button"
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
            transition: 'opacity 0.2s, background-color 0.2s',
            opacity: 0,
            pointerEvents: 'none',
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
        onWheel={(e) => {
          e.stopPropagation();
        }}
      >
        {containerReady && containerRef.current && innerContainerRef.current &&
         containerRef.current.clientHeight > 0 && containerRef.current.clientWidth > 0 &&
         innerContainerRef.current.clientHeight > 0 && innerContainerRef.current.clientWidth > 0 ? (
          <ReactECharts
            ref={echartsRef}
            option={chartOption}
            notMerge={false} // 设置为false，让ECharts智能合并配置变化
            style={{ height: '100%', width: '100%', minHeight: '200px' }}
            opts={{ renderer: 'canvas' }}
            onEvents={{
              click: handleChartEvents,
              // 阻止滚轮事件，防止图表缩放
              mousewheel: (e: any) => {
                if (e.event) {
                  e.event.stopPropagation();
                  e.event.preventDefault();
                }
                return false;
              },
              // 也处理 wheel 事件（现代浏览器）
              wheel: (e: any) => {
                if (e.event) {
                  e.event.stopPropagation();
                  e.event.preventDefault();
                }
                return false;
              }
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
      
      {/* 删除确认对话框 */}
      <DeleteConfirmDialog
        show={showDeleteConfirm}
        itemTitle="图表"
        hasChildren={false}
        onConfirm={() => {
          setShowDeleteConfirm(false);
          if (onDelete) {
            onDelete();
          }
        }}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
}

// 使用 memo 优化，避免不必要的重新渲染
export const ChartContainer = memo(ChartContainerComponent, (prevProps, nextProps) => {
  return (
    prevProps.chartOption === nextProps.chartOption &&
    prevProps.containerReady === nextProps.containerReady &&
    prevProps.isInMultiColumn === nextProps.isInMultiColumn &&
    prevProps.height === nextProps.height &&
    prevProps.localHeight === nextProps.localHeight &&
    prevProps.isResizing === nextProps.isResizing
  );
});

