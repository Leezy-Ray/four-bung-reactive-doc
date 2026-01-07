'use client';

import { useMemo, useRef, useEffect, memo } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type OnChangeFn,
} from '@tanstack/react-table';
import type { TableRow, MetricInfo, FormulaColumn } from '@/types/table';

interface MetricTableSectionProps {
  data: TableRow[];
  metrics: MetricInfo[];
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
  decimalPlaces: number;
  getColumnLetter: (index: number) => string;
  onHeaderHeightChange?: (height: number) => void;
  width?: string;
  isFormulaEditing?: boolean;
  onColumnClick?: (columnIndex: number) => void;
}

export const MetricTableSection = memo(({
  data,
  metrics,
  sorting,
  onSortingChange,
  decimalPlaces,
  getColumnLetter,
  onHeaderHeightChange,
  width = '70%',
  isFormulaEditing,
  onColumnClick,
}: MetricTableSectionProps) => {
  const headerRowRef = useRef<HTMLTableRowElement>(null);

  // 监听表头高度变化
  useEffect(() => {
    if (headerRowRef.current && onHeaderHeightChange) {
      const updateHeight = () => {
        const height = headerRowRef.current?.offsetHeight;
        if (height && height > 0) {
          onHeaderHeightChange(height);
        }
      };

      updateHeight();
      const resizeObserver = new ResizeObserver(updateHeight);
      resizeObserver.observe(headerRowRef.current);

      return () => {
        resizeObserver.disconnect();
      };
    }
  }, [onHeaderHeightChange]);

  // 定义日期列
  const dateColumn = useMemo<ColumnDef<TableRow>>(() => ({
    accessorKey: 'date',
    header: '日期',
    enableSorting: true,
    cell: ({ getValue }) => {
      const date = getValue() as string;
      return <div style={{ padding: '8px', whiteSpace: 'nowrap' }}>{date}</div>;
    },
  }), []);

  // 定义指标列
  const metricColumns = useMemo<ColumnDef<TableRow>[]>(() => {
    return metrics.map((metric) => ({
      accessorKey: metric.columnKey,
      header: metric.name,
      enableSorting: false,
      cell: ({ getValue }) => {
        const value = getValue() as number | null;
        return (
          <span>
            {value !== null && value !== undefined ? value.toLocaleString('zh-CN', {
              minimumFractionDigits: decimalPlaces,
              maximumFractionDigits: decimalPlaces,
            }) : '-'}
          </span>
        );
      },
    }));
  }, [metrics, decimalPlaces]);

  // 创建表格实例
  const table = useReactTable({
    data,
    columns: [dateColumn, ...metricColumns],
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    state: { sorting },
    onSortingChange,
  });

  return (
    <div
      data-table-section="metric"
      style={{
        width: width,
        overflowY: 'visible', // 纵向滚动由外层容器统一处理，内容自然扩展
        overflowX: 'auto', // 横向滚动独立处理
        borderRight: '2px solid #d1d5db',
        flexShrink: 0,
        alignSelf: 'flex-start', // 让内容自然扩展，不被 flex 拉伸
      }}
    >
      <table
        style={{
          width: 'auto',
          borderCollapse: 'collapse',
          fontSize: '14px',
          tableLayout: 'auto',
        }}
      >
        <thead>
          {/* 列坐标行 */}
          <tr>
            <th
              style={{
                padding: '8px',
                textAlign: 'center',
                backgroundColor: '#f3f4f6',
                border: '1px solid #e5e7eb',
                fontWeight: 500,
                fontSize: '12px',
                color: '#6b7280',
                position: 'sticky',
                top: 0,
                left: 0,
                zIndex: 15,
                width: '40px',
                minWidth: '40px',
              }}
            />
            <th
              style={{
                padding: '8px',
                textAlign: 'center',
                backgroundColor: '#f9fafb',
                border: '1px solid #e5e7eb',
                fontWeight: 500,
                fontSize: '12px',
                color: '#6b7280',
                position: 'sticky',
                top: 0,
                left: '40px',
                zIndex: 12,
              }}
            />
            {metrics.map((metric, index) => {
              const columnLetter = getColumnLetter(index);
              return (
                <th
                  key={`coord-${metric.columnKey}`}
                  onClick={() => onColumnClick?.(index)}
                  style={{
                    padding: '8px',
                    textAlign: 'center',
                    backgroundColor: isFormulaEditing ? '#dbeafe' : '#f9fafb',
                    border: isFormulaEditing ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                    fontWeight: isFormulaEditing ? 600 : 500,
                    fontSize: '12px',
                    color: isFormulaEditing ? '#1d4ed8' : '#6b7280',
                    position: 'sticky',
                    top: 0,
                    zIndex: 12,
                    cursor: isFormulaEditing ? 'pointer' : 'default',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {columnLetter}
                </th>
              );
            })}
          </tr>
          {/* 表头行 */}
          {table.getHeaderGroups().map(headerGroup => (
            <tr key={headerGroup.id} ref={headerRowRef}>
              <th
                style={{
                  padding: '12px 8px',
                  textAlign: 'center',
                  backgroundColor: '#f3f4f6',
                  border: '1px solid #e5e7eb',
                  borderBottom: '2px solid #e5e7eb',
                  fontWeight: 500,
                  fontSize: '12px',
                  color: '#6b7280',
                  position: 'sticky',
                  left: 0,
                  zIndex: 11,
                  minWidth: '40px',
                }}
              />
              {headerGroup.headers.map(header => (
                <th
                  key={header.id}
                  style={{
                    padding: '12px 8px',
                    textAlign: 'left',
                    backgroundColor: '#f9fafb',
                    border: '1px solid #e5e7eb',
                    borderBottom: '2px solid #e5e7eb',
                    fontWeight: 600,
                    cursor: header.column.getCanSort() ? 'pointer' : 'default',
                    userSelect: 'none',
                    position: 'sticky',
                    top: '28px',
                    zIndex: 10,
                    height: 'auto',
                    minHeight: '44px',
                    verticalAlign: 'top',
                    lineHeight: '1.5',
                    ...(header.column.id === 'date' ? { left: '40px' } : {}),
                  }}
                  onClick={header.column.getToggleSortingHandler()}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minHeight: '20px' }}>
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {header.column.getCanSort() && (
                      <span style={{ fontSize: '12px', color: '#6b7280' }}>
                        {{
                          asc: '↑',
                          desc: '↓',
                        }[header.column.getIsSorted() as string] ?? '⇅'}
                      </span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td
                colSpan={table.getAllColumns().length + 1}
                style={{
                  padding: '40px',
                  textAlign: 'center',
                  color: '#6b7280',
                }}
              >
                暂无数据
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map(row => (
              <tr
                key={row.id}
                onMouseEnter={e => {
                  e.currentTarget.style.backgroundColor = '#f9fafb';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.backgroundColor = 'white';
                }}
              >
                <td
                  style={{
                    padding: '8px',
                    textAlign: 'center',
                    backgroundColor: '#f3f4f6',
                    border: '1px solid #e5e7eb',
                    fontWeight: 500,
                    fontSize: '12px',
                    color: '#6b7280',
                    position: 'sticky',
                    left: 0,
                    zIndex: 5,
                    minWidth: '40px',
                  }}
                >
                  {row.index + 1}
                </td>
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    style={{
                      padding: '8px',
                      textAlign: 'right',
                      border: '1px solid #e5e7eb',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
});

MetricTableSection.displayName = 'MetricTableSection';

interface FormulaTableSectionProps {
  data: TableRow[];
  formulaColumns: FormulaColumn[];
  sorting: SortingState;
  onSortingChange: OnChangeFn<SortingState>;
  decimalPlaces: number;
  metrics: MetricInfo[];
  getColumnLetter: (index: number) => string;
  headerHeight?: number | null;
  width?: string;
}

export const FormulaTableSection = memo(({
  data,
  formulaColumns,
  sorting,
  onSortingChange,
  decimalPlaces,
  metrics,
  getColumnLetter,
  headerHeight,
  width = '30%',
}: FormulaTableSectionProps) => {
  // 定义公式列
  const formulaColumnDefs = useMemo<ColumnDef<TableRow>[]>(() => {
    return formulaColumns.map((formulaCol, index) => ({
      id: `formula_${index}_${formulaCol.name}`,
      accessorKey: formulaCol.name,
      header: formulaCol.name,
      enableSorting: false,
      cell: ({ getValue }) => {
        const value = getValue() as number | null;
        return (
          <div style={{ padding: '8px', textAlign: 'right', fontWeight: 500, whiteSpace: 'nowrap' }}>
            {value !== null && value !== undefined ? value.toLocaleString('zh-CN', {
              minimumFractionDigits: decimalPlaces,
              maximumFractionDigits: decimalPlaces,
            }) : '-'}
          </div>
        );
      },
    }));
  }, [formulaColumns, decimalPlaces]);

  // 创建表格实例
  const table = useReactTable({
    data,
    columns: formulaColumnDefs,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    state: { sorting },
    onSortingChange,
  });

  return (
    <div
      data-table-section="formula"
      style={{
        width: width,
        overflowY: 'visible', // 纵向滚动由外层容器统一处理，内容自然扩展
        overflowX: 'auto', // 横向滚动独立处理
        flexShrink: 0,
        alignSelf: 'flex-start', // 让内容自然扩展，不被 flex 拉伸
      }}
    >
      <table
        style={{
          width: 'auto',
          borderCollapse: 'collapse',
          fontSize: '14px',
          tableLayout: 'auto',
        }}
      >
        <thead>
          {/* 列坐标行 */}
          <tr>
            {formulaColumns.map((formulaCol, index) => {
              const columnLetter = getColumnLetter(metrics.length + index);
              return (
                <th
                  key={`coord-formula-${index}`}
                  style={{
                    padding: '8px',
                    textAlign: 'center',
                    backgroundColor: '#f9fafb',
                    border: '1px solid #e5e7eb',
                    fontWeight: 500,
                    fontSize: '12px',
                    color: '#6b7280',
                    position: 'sticky',
                    top: 0,
                    zIndex: 12,
                  }}
                >
                  {columnLetter}
                </th>
              );
            })}
          </tr>
          {/* 表头行 */}
          {table.getHeaderGroups().map(headerGroup => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map(header => (
                <th
                  key={header.id}
                  style={{
                    padding: '12px 8px',
                    textAlign: 'left',
                    backgroundColor: '#f9fafb',
                    border: '1px solid #e5e7eb',
                    borderBottom: '2px solid #e5e7eb',
                    fontWeight: 600,
                    cursor: 'default',
                    userSelect: 'none',
                    position: 'sticky',
                    top: '28px',
                    zIndex: 10,
                    ...(headerHeight ? { height: `${headerHeight}px`, minHeight: `${headerHeight}px` } : { height: 'auto', minHeight: '44px' }),
                    verticalAlign: 'top',
                    lineHeight: '1.5',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minHeight: '20px' }}>
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </div>
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td
                colSpan={table.getAllColumns().length}
                style={{
                  padding: '40px',
                  textAlign: 'center',
                  color: '#6b7280',
                }}
              >
                暂无数据
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map(row => (
              <tr
                key={row.id}
                onMouseEnter={e => {
                  e.currentTarget.style.backgroundColor = '#f9fafb';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.backgroundColor = 'white';
                }}
              >
                {row.getVisibleCells().map(cell => (
                  <td
                    key={cell.id}
                    style={{
                      padding: '8px',
                      textAlign: 'right',
                      border: '1px solid #e5e7eb',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
});

FormulaTableSection.displayName = 'FormulaTableSection';

