'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import type { SortingState } from '@tanstack/react-table';
import { evaluateFormula, parseFormula } from '@/lib/utils/formula-parser';
import { useTableData } from '@/hooks/useTableData';
import { useTableDataProcessing } from '@/hooks/useTableDataProcessing';
import TableConfigDialog from './TableConfigDialog';
import TableFormulaDialog from './TableFormulaDialog';
import TableToolbar from './TableToolbar';
import { MetricTableSection, FormulaTableSection } from './TableSections';
import type { TableDataProps, FormulaColumn, MetricInfo } from '@/types/table';

export default function TableData({
  metricIds,
  startDate,
  endDate,
  decimalPlaces = 2,
  formulaColumns = [],
  height = '400px',
  onConfigUpdate,
  onHeightUpdate,
  tableDomNode,
}: TableDataProps) {
  // 使用 SWR 获取表格数据
  const { data: rawData, metrics, loading, error } = useTableData({
    metricIds,
    startDate,
    endDate,
  });

  const [sorting, setSorting] = useState<SortingState>([]);
  const [localFormulaColumns, setLocalFormulaColumns] = useState<FormulaColumn[]>(formulaColumns || []);
  const [showFormulaDialog, setShowFormulaDialog] = useState(false);
  const [showConfigMenu, setShowConfigMenu] = useState(false);
  const [formulaDialogPosition, setFormulaDialogPosition] = useState({ x: 0, y: 0 });
  const [isFormulaEditing, setIsFormulaEditing] = useState(false);
  const [metricHeaderHeight, setMetricHeaderHeight] = useState<number | null>(null);
  const [metricColumnWidth, setMetricColumnWidth] = useState(70);
  const [isHovered, setIsHovered] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // 稳定 formulaColumns 引用
  const stableFormulaColumns = useMemo(() => {
    return localFormulaColumns;
  }, [localFormulaColumns]);

  // 对原始数据进行前向填充处理
  const filledData = useTableDataProcessing(rawData, metrics);

  // 计算公式列的数据
  const data = useMemo(() => {
    if (filledData.length === 0) return filledData;
    if (stableFormulaColumns.length === 0) return filledData;

    return filledData.map((row, rowIndex) => {
      const newRow = { ...row };

      stableFormulaColumns.forEach(formulaCol => {
        try {
          const { parsedFormula, metricIndices } = parseFormula(
            formulaCol.formula,
            metricIds.length,
            filledData.length
          );

          const values = metricIndices.map(idx => {
            const metric = metrics[idx];
            if (!metric) return null;
            const value = row[metric.columnKey];
            return value !== null && value !== undefined ? parseFloat(String(value)) : null;
          });

          const allRowsData = filledData.map(r => {
            const rowData: Record<string, number | null> = {};
            metrics.forEach((metric: MetricInfo) => {
              const val = r[metric.columnKey];
              rowData[metric.columnKey] = val !== null && val !== undefined ? parseFloat(String(val)) : null;
            });
            return rowData;
          });

          const currentRowData: Record<string, number | null> = {};
          metrics.forEach((metric: MetricInfo) => {
            const val = row[metric.columnKey];
            currentRowData[metric.columnKey] = val !== null && val !== undefined ? parseFloat(String(val)) : null;
          });

          const calculatedValue = evaluateFormula(
            parsedFormula,
            values,
            currentRowData,
            rowIndex,
            allRowsData,
            metrics,
            metricIndices
          );

          newRow[formulaCol.name] = calculatedValue;
        } catch (err) {
          console.error(`Error calculating formula ${formulaCol.name}:`, err);
          newRow[formulaCol.name] = null;
        }
      });

      return newRow;
    });
  }, [filledData, stableFormulaColumns, metrics, metricIds.length]);

  // 当外部 formulaColumns 变化时更新本地状态
  useEffect(() => {
    if (formulaColumns && JSON.stringify(formulaColumns) !== JSON.stringify(localFormulaColumns)) {
      setLocalFormulaColumns(formulaColumns);
    }
  }, [formulaColumns, localFormulaColumns]);

  // 获取列字母（A, B, C, ...）
  const getColumnLetter = (index: number): string => {
    return String.fromCharCode(65 + index);
  };

  // 处理列头点击（在公式编辑模式下插入列引用）
  const handleColumnClickRef = useRef<((columnIndex: number) => void) | null>(null);
  
  const handleColumnClick = (columnIndex: number) => {
    if (handleColumnClickRef.current) {
      handleColumnClickRef.current(columnIndex);
    }
  };

  // 处理添加公式
  const handleAddFormula = (formula: FormulaColumn) => {
    const updated = [...localFormulaColumns, formula];
    setLocalFormulaColumns(updated);

    if (onConfigUpdate) {
      onConfigUpdate({
        metricIds,
        startDate,
        endDate,
        formulaColumns: updated,
      });
    }
  };

  // 处理删除公式
  const handleRemoveFormula = (index: number) => {
    const updated = localFormulaColumns.filter((_, i) => i !== index);
    setLocalFormulaColumns(updated);

    if (onConfigUpdate) {
      onConfigUpdate({
        metricIds,
        startDate,
        endDate,
        formulaColumns: updated.length > 0 ? updated : undefined,
      });
    }
  };

  if (loading) {
    return (
      <div style={{
        padding: '20px',
        textAlign: 'center',
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        加载中...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{
        padding: '20px',
        textAlign: 'center',
        color: 'red',
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        错误: {error}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        width: '100%',
        height,
        overflow: 'hidden',
        border: '1px solid #e5e7eb',
        borderRadius: '8px',
        backgroundColor: 'white',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <TableToolbar
        isHovered={isHovered}
        showFormulaDialog={showFormulaDialog}
        showConfigMenu={showConfigMenu}
        onConfigClick={() => setShowConfigMenu(true)}
        onFormulaClick={(e) => {
          const button = e.currentTarget;
          const rect = button.getBoundingClientRect();
          setFormulaDialogPosition({
            x: rect.right - 300,
            y: rect.bottom + 8,
          });
          setShowFormulaDialog(true);
        }}
        formulaColumns={localFormulaColumns}
        onRemoveFormula={handleRemoveFormula}
      />

      <TableConfigDialog
        open={showConfigMenu}
        onClose={() => setShowConfigMenu(false)}
        onInsert={(newConfig) => {
          if (onConfigUpdate) {
            onConfigUpdate({
              metricIds: newConfig.metricIds,
              startDate: newConfig.startDate,
              endDate: newConfig.endDate,
              decimalPlaces: newConfig.decimalPlaces,
              formulaColumns: stableFormulaColumns,
            });
          }
        }}
        centerMode={true}
        editMode={true}
        initialMetricIds={metricIds}
        initialStartDate={startDate}
        initialEndDate={endDate}
        initialDecimalPlaces={decimalPlaces}
      />

      <TableFormulaDialog
        open={showFormulaDialog}
        position={formulaDialogPosition}
        metrics={metrics}
        metricIds={metricIds}
        dataLength={data.length}
        onClose={() => setShowFormulaDialog(false)}
        onAdd={handleAddFormula}
        onColumnClick={handleColumnClickRef}
        isFormulaEditing={isFormulaEditing}
        onFormulaEditingChange={setIsFormulaEditing}
      />

      {/* 共享滚动容器 - 使用 CSS 实现同步纵向滚动 */}
      <div
        ref={scrollContainerRef}
        style={{
          paddingTop: localFormulaColumns.length > 0 ? '40px' : '0',
          display: 'flex',
          width: '100%',
          flex: 1,
          minHeight: 0,
          maxHeight: '100%', // 限制最大高度，确保可以滚动
          position: 'relative',
          overflowY: 'auto', // 纵向滚动由外层容器统一处理
          overflowX: 'hidden', // 横向滚动由内部表格各自处理
        }}
      >
        <MetricTableSection
          data={data}
          metrics={metrics}
          sorting={sorting}
          onSortingChange={setSorting}
          decimalPlaces={decimalPlaces}
          getColumnLetter={getColumnLetter}
          onHeaderHeightChange={setMetricHeaderHeight}
          width={`${metricColumnWidth}%`}
          isFormulaEditing={isFormulaEditing}
          onColumnClick={handleColumnClick}
        />

        {/* 可拖拽分隔线 */}
        {stableFormulaColumns.length > 0 && (
          <div
            onMouseDown={(e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              if (e.nativeEvent) {
                e.nativeEvent.stopImmediatePropagation();
              }

              const container = e.currentTarget.parentElement;
              if (!container) return;

              const metricSection = container.querySelector('[data-table-section="metric"]') as HTMLElement;
              const formulaSection = container.querySelector('[data-table-section="formula"]') as HTMLElement;
              if (!metricSection || !formulaSection) return;

              const startX = e.clientX;
              const containerWidth = container.clientWidth;
              const startMetricWidth = metricColumnWidth;

              let pendingUpdate = false;
              let latestMetricWidth = startMetricWidth;

              const handleMouseMove = (e: MouseEvent) => {
                const deltaX = e.clientX - startX;
                const deltaPercent = (deltaX / containerWidth) * 100;
                latestMetricWidth = Math.max(20, Math.min(80, startMetricWidth + deltaPercent));

                if (!pendingUpdate) {
                  pendingUpdate = true;
                  requestAnimationFrame(() => {
                    metricSection.style.width = `${latestMetricWidth}%`;
                    formulaSection.style.width = `${100 - latestMetricWidth}%`;
                    pendingUpdate = false;
                  });
                }
              };

              const handleMouseUp = () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
                setMetricColumnWidth(latestMetricWidth);
              };

              document.addEventListener('mousemove', handleMouseMove);
              document.addEventListener('mouseup', handleMouseUp);
              document.body.style.cursor = 'col-resize';
              document.body.style.userSelect = 'none';
            }}
            style={{
              width: '8px',
              backgroundColor: 'transparent',
              cursor: 'col-resize',
              flexShrink: 0,
              position: 'sticky',
              top: 0,
              alignSelf: 'stretch',
              zIndex: 100,
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e: React.MouseEvent<HTMLDivElement>) => {
              e.currentTarget.style.backgroundColor = '#3b82f6';
            }}
            onMouseLeave={(e: React.MouseEvent<HTMLDivElement>) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          />
        )}

        {stableFormulaColumns.length > 0 && (
          <FormulaTableSection
            data={data}
            formulaColumns={stableFormulaColumns}
            sorting={sorting}
            onSortingChange={setSorting}
            decimalPlaces={decimalPlaces}
            metrics={metrics}
            getColumnLetter={getColumnLetter}
            headerHeight={metricHeaderHeight}
            width={`${100 - metricColumnWidth}%`}
          />
        )}
      </div>

      {/* 高度调整手柄 */}
      {tableDomNode && (
        <div
          data-resize-handle="true"
          onMouseDown={(e: React.MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.nativeEvent) {
              e.nativeEvent.stopImmediatePropagation();
            }

            const containerRect = containerRef.current?.getBoundingClientRect();
            const startY = e.clientY;
            const startHeight = containerRect?.height || parseInt(height.replace('px', '') || '400');

            let currentHeight = startHeight;

            const handleMouseMove = (e: MouseEvent) => {
              const deltaY = e.clientY - startY;
              currentHeight = Math.max(200, Math.min(2000, startHeight + deltaY));
              const newHeightStr = `${currentHeight}px`;

              if (containerRef.current) {
                containerRef.current.style.height = newHeightStr;
                containerRef.current.style.minHeight = newHeightStr;
                containerRef.current.style.maxHeight = newHeightStr;
              }
            };

            const handleMouseUp = () => {
              document.removeEventListener('mousemove', handleMouseMove);
              document.removeEventListener('mouseup', handleMouseUp);
              document.body.style.cursor = '';
              document.body.style.userSelect = '';

              const finalHeightStr = `${currentHeight}px`;

              if (tableDomNode) {
                tableDomNode.setAttribute('data-table-height', finalHeightStr);
                tableDomNode.style.height = finalHeightStr;
                tableDomNode.style.minHeight = finalHeightStr;
                tableDomNode.style.maxHeight = finalHeightStr;
              }

              if (onHeightUpdate) {
                onHeightUpdate(finalHeightStr);
              }
            };

            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            document.body.style.cursor = 'row-resize';
            document.body.style.userSelect = 'none';
          }}
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: '8px',
            cursor: 'row-resize',
            backgroundColor: 'transparent',
            transition: 'background-color 0.2s',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 200,
          }}
          onMouseEnter={(e: React.MouseEvent<HTMLDivElement>) => {
            e.currentTarget.style.backgroundColor = '#e5e7eb';
          }}
          onMouseLeave={(e: React.MouseEvent<HTMLDivElement>) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <div
            style={{
              width: '40px',
              height: '3px',
              backgroundColor: '#9ca3af',
              borderRadius: '2px',
            }}
          />
        </div>
      )}
    </div>
  );
}
