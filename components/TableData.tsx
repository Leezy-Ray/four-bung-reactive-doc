'use client';

import { useState, useMemo, useEffect, useRef, memo } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { evaluateFormula, parseFormula, validateFormula } from '@/lib/utils/formula-parser';
import { getGlobalQuillInstance } from '@/lib/quill/utils/quill-instance';

export interface TableDataProps {
  metricIds: number[];
  startDate: string;
  endDate: string;
  formulaColumns?: Array<{
    name: string;
    formula: string;
  }>;
  height?: string;
  onConfigUpdate?: (config: {
    metricIds: number[];
    startDate: string;
    endDate: string;
    formulaColumns?: Array<{ name: string; formula: string }>;
  }) => void;
  onHeightUpdate?: (newHeight: string) => void;
  onDelete?: () => void;
  tableDomNode?: HTMLElement;
}

interface TableRow {
  date: string;
  [key: string]: string | number | null;
}

interface MetricInfo {
  id: number;
  name: string;
  columnKey: string;
}

export default function TableData({
  metricIds,
  startDate,
  endDate,
  formulaColumns = [],
  height = '400px',
  onConfigUpdate,
  onHeightUpdate,
  onDelete,
  tableDomNode,
}: TableDataProps) {
  const [data, setData] = useState<TableRow[]>([]);
  const [metrics, setMetrics] = useState<MetricInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [localFormulaColumns, setLocalFormulaColumns] = useState<Array<{ name: string; formula: string }>>(formulaColumns || []);
  const [showFormulaDialog, setShowFormulaDialog] = useState(false);
  const [newFormula, setNewFormula] = useState('');
  const [isFormulaEditing, setIsFormulaEditing] = useState(false); // 是否在编辑公式模式
  const [metricHeaderHeight, setMetricHeaderHeight] = useState<number | null>(null); // 指标列表头高度
  const [metricColumnWidth, setMetricColumnWidth] = useState(70); // 指标列宽度百分比，初始为 70%
  const formulaInputRef = useRef<HTMLInputElement>(null);
  const formulaNameInputRef = useRef<HTMLInputElement>(null); // 非受控组件，通过ref获取值
  const formulaColumnsRef = useRef(localFormulaColumns);
  const prevFormulaColumnsStr = useRef<string>('');
  const formulaDialogRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // 稳定 formulaColumns 引用
  const formulaColumnsStr = JSON.stringify(localFormulaColumns);
  const stableFormulaColumns = useMemo(() => {
    if (formulaColumnsStr !== prevFormulaColumnsStr.current) {
      prevFormulaColumnsStr.current = formulaColumnsStr;
      formulaColumnsRef.current = localFormulaColumns;
    }
    return formulaColumnsRef.current;
  }, [formulaColumnsStr, localFormulaColumns]);

  // 当外部 formulaColumns 变化时更新本地状态
  useEffect(() => {
    if (formulaColumns && JSON.stringify(formulaColumns) !== JSON.stringify(localFormulaColumns)) {
      setLocalFormulaColumns(formulaColumns);
    }
  }, [formulaColumns]);

  // 点击外部关闭公式对话框
  useEffect(() => {
    if (!showFormulaDialog) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (formulaDialogRef.current && !formulaDialogRef.current.contains(event.target as Node)) {
        setShowFormulaDialog(false);
        // 清空非受控输入框
        if (formulaNameInputRef.current) {
          formulaNameInputRef.current.value = '';
        }
        setNewFormula('');
        setIsFormulaEditing(false);
      }
    };

    setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 0);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showFormulaDialog]);

  // 在输入框上直接添加原生事件监听器，确保在 Quill 之前处理事件
  // 参考 SearchableMetricSelect 的实现方式
  useEffect(() => {
    if (!showFormulaDialog) return;

    const formulaNameInput = formulaNameInputRef.current;
    const formulaInput = formulaInputRef.current;

    if (!formulaNameInput && !formulaInput) return;

    // 使用捕获阶段来确保在 Quill 之前处理事件
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (target === formulaNameInput || target === formulaInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleFocus = (e: FocusEvent) => {
      if (e.target === formulaNameInput || e.target === formulaInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleInput = (e: Event) => {
      if (e.target === formulaNameInput || e.target === formulaInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target === formulaNameInput || e.target === formulaInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    // 在 document 上添加监听器（捕获阶段，最早处理）
    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('focus', handleFocus, true);
    document.addEventListener('input', handleInput, true);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('keyup', handleKeyDown, true);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('focus', handleFocus, true);
      document.removeEventListener('input', handleInput, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('keyup', handleKeyDown, true);
    };
  }, [showFormulaDialog]);

  // 获取表格数据
  useEffect(() => {
    if (metricIds.length === 0 || !startDate || !endDate) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const fetchData = async () => {
      try {
        const params = new URLSearchParams({
          metricIds: metricIds.join(','),
          startDate,
          endDate,
        });

        const response = await fetch(`/api/table-data?${params}`);
        const result = await response.json();

        if (!result.success) {
          throw new Error(result.error || 'Failed to fetch table data');
        }

        const fetchedMetrics = result.metrics || [];
        setMetrics(fetchedMetrics);
        
        // 处理原始数据
        let tableData: TableRow[] = (result.data || []).map((row: any) => {
          const newRow: TableRow = { date: row.date };
          fetchedMetrics.forEach((metric: MetricInfo) => {
            newRow[metric.columnKey] = row[metric.columnKey] ?? null;
          });
          return newRow;
        });

        // 如果有公式列，计算值
        if (stableFormulaColumns.length > 0 && tableData.length > 0) {
          tableData = tableData.map((row, rowIndex) => {
            const newRow = { ...row };
            
            stableFormulaColumns.forEach(formulaCol => {
              try {
                // 解析公式，获取使用的指标索引
                const { parsedFormula, metricIndices } = parseFormula(
                  formulaCol.formula,
                  metricIds.length,
                  tableData.length
                );
                
                // 获取指标值（用于单独的指标引用，如 A, B, C）
                const values = metricIndices.map(idx => {
                  const metric = fetchedMetrics[idx];
                  if (!metric) return null;
                  const value = row[metric.columnKey];
                  return value !== null && value !== undefined ? parseFloat(String(value)) : null;
                });
                
                // 准备所有行的数据（用于单元格引用，如 A1, B2）
                const allRowsData = tableData.map(r => {
                  const rowData: Record<string, number | null> = {};
                  fetchedMetrics.forEach((metric: MetricInfo) => {
                    const val = r[metric.columnKey];
                    rowData[metric.columnKey] = val !== null && val !== undefined ? parseFloat(String(val)) : null;
                  });
                  return rowData;
                });
                
                // 当前行数据
                const currentRowData: Record<string, number | null> = {};
                fetchedMetrics.forEach((metric: MetricInfo) => {
                  const val = row[metric.columnKey];
                  currentRowData[metric.columnKey] = val !== null && val !== undefined ? parseFloat(String(val)) : null;
                });
                
                // 计算公式值
                const calculatedValue = evaluateFormula(
                  parsedFormula, 
                  values,
                  currentRowData,
                  rowIndex,
                  allRowsData,
                  fetchedMetrics
                );
                newRow[formulaCol.name] = calculatedValue;
              } catch (err) {
                console.error(`Error calculating formula ${formulaCol.name}:`, err);
                newRow[formulaCol.name] = null;
              }
            });
            
            return newRow;
          });
        }

        setData(tableData);
      } catch (err: any) {
        console.error('Error fetching table data:', err);
        setError(err.message || 'Failed to fetch table data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [metricIds, startDate, endDate, stableFormulaColumns]);

  // 获取列字母（A, B, C, ...）
  const getColumnLetter = (index: number): string => {
    return String.fromCharCode(65 + index); // A=65
  };

  // 定义日期列
  const dateColumn = useMemo<ColumnDef<TableRow>>(() => ({
    accessorKey: 'date',
    header: '日期',
    enableSorting: true, // 只有日期列可排序
    cell: ({ getValue }) => {
      const date = getValue() as string;
      return <div style={{ padding: '8px', whiteSpace: 'nowrap' }}>{date}</div>;
    },
  }), []);

  // 定义指标列
  const metricColumns = useMemo<ColumnDef<TableRow>[]>(() => {
    return metrics.map((metric, index) => {
      const columnLetter = getColumnLetter(index);
      return {
        accessorKey: metric.columnKey,
        header: metric.name,
        enableSorting: false, // 指标列不可排序
        cell: ({ getValue, row }) => {
          const value = getValue() as number | null;
          const rowIndex = row.index + 1; // 行号从1开始
          const cellRef = `${columnLetter}${rowIndex}`;
          
          return (
            <div 
              style={{ 
                padding: '8px', 
                textAlign: 'right',
                whiteSpace: 'nowrap',
                cursor: isFormulaEditing ? 'pointer' : 'default',
                backgroundColor: isFormulaEditing ? '#f0f9ff' : 'transparent',
                transition: 'background-color 0.2s',
              }}
              onClick={(e) => {
                if (isFormulaEditing && formulaInputRef.current) {
                  e.stopPropagation();
                  const input = formulaInputRef.current;
                  const cursorPos = input.selectionStart || input.value.length;
                  const newFormula = 
                    input.value.slice(0, cursorPos) + 
                    cellRef + 
                    input.value.slice(cursorPos);
                  setNewFormula(newFormula);
                  
                  // 设置光标位置
                  setTimeout(() => {
                    input.focus();
                    input.setSelectionRange(cursorPos + cellRef.length, cursorPos + cellRef.length);
                  }, 0);
                }
              }}
              onMouseEnter={(e) => {
                if (isFormulaEditing) {
                  e.currentTarget.style.backgroundColor = '#dbeafe';
                }
              }}
              onMouseLeave={(e) => {
                if (isFormulaEditing) {
                  e.currentTarget.style.backgroundColor = '#f0f9ff';
                } else {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }
              }}
              title={isFormulaEditing ? `点击插入 ${cellRef}` : cellRef}
            >
              {value !== null && value !== undefined ? value.toLocaleString('zh-CN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }) : '-'}
            </div>
          );
        },
      };
    });
  }, [metrics, isFormulaEditing]);

  // 定义公式列
  const formulaColumnDefs = useMemo<ColumnDef<TableRow>[]>(() => {
    return stableFormulaColumns.map(formulaCol => ({
      accessorKey: formulaCol.name,
      header: formulaCol.name,
      enableSorting: false, // 计算列不可排序
      cell: ({ getValue }) => {
        const value = getValue() as number | null;
        return (
          <div style={{ padding: '8px', textAlign: 'right', fontWeight: 500, whiteSpace: 'nowrap' }}>
            {value !== null && value !== undefined ? value.toLocaleString('zh-CN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }) : '-'}
          </div>
        );
      },
    }));
  }, [stableFormulaColumns]);

  // 创建指标列表格实例
  const metricTable = useReactTable({
    data,
    columns: [dateColumn, ...metricColumns],
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    state: {
      sorting,
    },
    onSortingChange: setSorting,
  });

  // 创建公式列表格实例（不包含日期列）
  const formulaTable = useReactTable({
    data,
    columns: formulaColumnDefs, // 移除 dateColumn
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    state: {
      sorting,
    },
    onSortingChange: setSorting,
  });

  // 处理添加公式
  const handleAddFormula = () => {
    // 从ref获取列名（非受控组件）
    const formulaName = formulaNameInputRef.current?.value.trim() || '';
    const formulaValue = newFormula.trim();
    
    if (!formulaName || !formulaValue) {
      alert('请输入公式名称和公式');
      return;
    }

    if (metricIds.length === 0) {
      alert('没有可用的指标');
      return;
    }

    // 移除开头的 = 号（如果有）
    let formulaToValidate = formulaValue;
    if (formulaToValidate.startsWith('=')) {
      formulaToValidate = formulaToValidate.slice(1);
    }

    const validation = validateFormula(formulaToValidate, metricIds.length, data.length);
    if (!validation.valid) {
      alert(validation.error || '公式验证失败');
      return;
    }

    const newFormulaCol = { 
      name: formulaName, 
      formula: formulaToValidate 
    };
    const updated = [...localFormulaColumns, newFormulaCol];
    setLocalFormulaColumns(updated);
    
    // 通知父组件更新配置
    if (onConfigUpdate) {
      onConfigUpdate({
        metricIds,
        startDate,
        endDate,
        formulaColumns: updated,
      });
    }

    // 清空输入框（非受控组件通过ref清空）
    if (formulaNameInputRef.current) {
      formulaNameInputRef.current.value = '';
    }
    setNewFormula('');
    setIsFormulaEditing(false);
    setShowFormulaDialog(false);
  };

  // 处理删除公式
  const handleRemoveFormula = (index: number) => {
    const updated = localFormulaColumns.filter((_, i) => i !== index);
    setLocalFormulaColumns(updated);
    
    // 通知父组件更新配置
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
      style={{
        width: '100%',
        height,
        overflow: 'auto',
        border: '1px solid #e5e7eb',
        borderRadius: '8px',
        backgroundColor: 'white',
        position: 'relative',
      }}
    >
      {/* 添加公式按钮 */}
      <div
        style={{
          position: 'absolute',
          top: '8px',
          right: '8px',
          zIndex: 20,
        }}
      >
        <button
          onClick={() => setShowFormulaDialog(true)}
          style={{
            padding: '6px 12px',
            fontSize: '12px',
            backgroundColor: '#3b82f6',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#2563eb';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#3b82f6';
          }}
        >
          + 添加计算列
        </button>
      </div>

      {/* 公式配置对话框 */}
      {showFormulaDialog && (
        <div
          ref={formulaDialogRef}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onKeyUp={(e) => e.stopPropagation()}
          onKeyPress={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: '40px',
            right: '8px',
            backgroundColor: 'white',
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            padding: '16px',
            minWidth: '300px',
            zIndex: 30,
            border: '1px solid #e5e7eb',
          }}
        >
          <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: 600 }}>
            添加计算列
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <input
              ref={formulaNameInputRef}
              type="text"
              placeholder="列名"
              defaultValue=""
              onMouseDown={(e) => {
                // 阻止事件冒泡到 Quill，防止焦点被抢走
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              onClick={(e) => {
                // 阻止事件冒泡到 Quill
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              onKeyDown={(e) => {
                // 阻止事件冒泡到 Quill
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              onFocus={(e) => {
                // 阻止事件冒泡，防止 Quill 干扰焦点
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              onBlur={(e) => {
                const input = e.target as HTMLInputElement;
                const relatedTarget = e.relatedTarget as HTMLElement;
                
                // 检查 relatedTarget 是否是 Quill 编辑器（ql-editor 类）
                const isQuillEditor = relatedTarget?.classList?.contains('ql-editor') || 
                                     relatedTarget?.closest('.ql-editor') !== null;
                
                // 如果焦点被转移到 Quill 编辑器，这是正常的（Quill 在输入时会尝试获取焦点）
                // 我们不需要恢复焦点，因为这会导致闪烁
                // 只有当焦点真正离开对话框（且不是 Quill 编辑器）时，才需要恢复
                if (relatedTarget && !formulaDialogRef.current?.contains(relatedTarget) && !isQuillEditor) {
                  // 延迟恢复焦点，避免与 Quill 冲突
                  setTimeout(() => {
                    if (formulaNameInputRef.current && document.activeElement !== formulaNameInputRef.current) {
                      formulaNameInputRef.current.focus();
                      // 恢复光标位置
                      const cursorPos = formulaNameInputRef.current.value.length;
                      formulaNameInputRef.current.setSelectionRange(cursorPos, cursorPos);
                    }
                  }, 0);
                }
              }}
              style={{
                padding: '6px 8px',
                border: '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '14px',
                textAlign: 'left',
                direction: 'ltr',
                width: '100%',
                boxSizing: 'border-box',
              }}
            />
            <input
              ref={formulaInputRef}
              type="text"
              placeholder="输入 = 开始编辑，然后点击单元格插入引用（如 A1, B2）"
              value={newFormula}
              onChange={(e) => {
                const value = e.target.value;
                setNewFormula(value);
                // 如果输入 = 开头，进入编辑模式
                if (value.startsWith('=')) {
                  setIsFormulaEditing(true);
                } else if (value.length === 0) {
                  setIsFormulaEditing(false);
                }
              }}
              onKeyDown={(e) => {
                // 阻止事件冒泡到 Quill
                e.stopPropagation();
                // ESC 退出编辑模式
                if (e.key === 'Escape') {
                  setIsFormulaEditing(false);
                }
              }}
              onMouseDown={(e) => {
                // 阻止事件冒泡到 Quill，防止焦点被抢走
                e.stopPropagation();
              }}
              onClick={(e) => {
                // 阻止事件冒泡到 Quill
                e.stopPropagation();
              }}
              onFocus={() => {
                // 如果以 = 开头，进入编辑模式
                if (newFormula.startsWith('=')) {
                  setIsFormulaEditing(true);
                }
              }}
              onBlur={() => {
                // 延迟退出编辑模式，允许点击单元格
                setTimeout(() => {
                  setIsFormulaEditing(false);
                }, 200);
              }}
              style={{
                padding: '6px 8px',
                border: isFormulaEditing ? '2px solid #3b82f6' : '1px solid #d1d5db',
                borderRadius: '4px',
                fontSize: '14px',
                fontFamily: 'monospace',
                backgroundColor: isFormulaEditing ? '#f0f9ff' : 'white',
              }}
            />
            <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
              {isFormulaEditing ? (
                <>提示：点击表格中的单元格插入引用（如 A1, B2）。列：A, B, C... 对应指标；行：1, 2, 3... 对应日期。</>
              ) : (
                <>提示：输入 = 开始编辑，然后点击单元格插入引用。支持函数：SUM, AVG, MAX, MIN 等。</>
              )}
            </div>
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              <button
                onClick={() => {
                  setShowFormulaDialog(false);
                  // 清空非受控输入框
                  if (formulaNameInputRef.current) {
                    formulaNameInputRef.current.value = '';
                  }
                  setNewFormula('');
                  setIsFormulaEditing(false);
                }}
                style={{
                  flex: 1,
                  padding: '6px 12px',
                  fontSize: '14px',
                  backgroundColor: '#f3f4f6',
                  color: '#374151',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                取消
              </button>
              <button
                onClick={handleAddFormula}
                style={{
                  flex: 1,
                  padding: '6px 12px',
                  fontSize: '14px',
                  backgroundColor: '#3b82f6',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                添加
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 已添加的公式列列表 */}
      {localFormulaColumns.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: '8px',
            left: '8px',
            zIndex: 20,
            display: 'flex',
            flexWrap: 'wrap',
            gap: '4px',
            maxWidth: 'calc(100% - 120px)',
          }}
        >
          {localFormulaColumns.map((formulaCol, index) => (
            <div
              key={index}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 8px',
                backgroundColor: '#f9fafb',
                borderRadius: '4px',
                fontSize: '12px',
                border: '1px solid #e5e7eb',
              }}
            >
              <span style={{ fontWeight: 500 }}>{formulaCol.name}:</span>
              <code style={{ fontSize: '11px', backgroundColor: 'white', padding: '2px 6px', borderRadius: '3px' }}>
                {formulaCol.formula}
              </code>
              <button
                onClick={() => handleRemoveFormula(index)}
                style={{
                  padding: '2px 6px',
                  fontSize: '11px',
                  backgroundColor: '#ef4444',
                  color: 'white',
                  border: 'none',
                  borderRadius: '3px',
                  cursor: 'pointer',
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      <div style={{ 
        paddingTop: localFormulaColumns.length > 0 ? '40px' : '0',
        display: 'flex',
        width: '100%',
        height: `calc(${height} - ${localFormulaColumns.length > 0 ? '40px' : '0px'})`,
        position: 'relative',
        overflowY: 'auto',
        overflowX: 'hidden',
      }}>
        {/* 指标列部分 */}
        <MetricTableSection
          table={metricTable}
          metrics={metrics}
          getColumnLetter={getColumnLetter}
          onHeaderHeightChange={setMetricHeaderHeight}
          width={`${metricColumnWidth}%`}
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
              
              const startX = e.clientX;
              const containerWidth = container.clientWidth;
              const startMetricWidth = metricColumnWidth;
              
              const handleMouseMove = (e: MouseEvent) => {
                const deltaX = e.clientX - startX;
                const deltaPercent = (deltaX / containerWidth) * 100;
                const newMetricWidth = Math.max(20, Math.min(80, startMetricWidth + deltaPercent));
                setMetricColumnWidth(newMetricWidth);
              };
              
              const handleMouseUp = () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
              };
              
              document.addEventListener('mousemove', handleMouseMove);
              document.addEventListener('mouseup', handleMouseUp);
              document.body.style.cursor = 'col-resize';
              document.body.style.userSelect = 'none';
            }}
            style={{
              width: '4px',
              backgroundColor: 'transparent',
              cursor: 'col-resize',
              flexShrink: 0,
              position: 'relative',
              zIndex: 10,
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
        {/* 计算列部分 */}
        {stableFormulaColumns.length > 0 && (
          <FormulaTableSection
            table={formulaTable}
            formulaColumns={stableFormulaColumns}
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
            
            // 从 DOM 节点读取初始高度，而不是从 prop 读取（参考 chart.ts）
            const startY = e.clientY;
            const currentHeightStr = tableDomNode.getAttribute('data-table-height') || tableDomNode.style.height || height;
            const startHeight = parseInt(currentHeightStr.replace('px', '') || '400');
            
            const handleMouseMove = (e: MouseEvent) => {
              const deltaY = e.clientY - startY;
              const newHeight = Math.max(200, Math.min(2000, startHeight + deltaY));
              const newHeightStr = `${newHeight}px`;
              
              // 更新 DOM - 参考 chart.ts 的实现方式
              // 同时更新 tableDomNode 和主容器的高度
              if (tableDomNode) {
                tableDomNode.setAttribute('data-table-height', newHeightStr);
                tableDomNode.style.height = newHeightStr;
                tableDomNode.style.minHeight = newHeightStr;
              }
              
              // 同时更新主容器的高度（参考 chart.ts 的实现）
              if (containerRef.current) {
                containerRef.current.style.height = newHeightStr;
                containerRef.current.style.minHeight = newHeightStr;
              }
              
              // 在拖拽过程中只更新 DOM，不调用 onHeightUpdate（避免频繁更新 TableBlot 的 value）
              // onHeightUpdate 会在 handleMouseUp 中调用一次，确保最终高度被保存
            };
            
            const handleMouseUp = () => {
              document.removeEventListener('mousemove', handleMouseMove);
              document.removeEventListener('mouseup', handleMouseUp);
              document.body.style.cursor = '';
              document.body.style.userSelect = '';
              
              // 确保最终高度被保存到 TableBlot 的 value 中（参考 chart.ts）
              if (tableDomNode && onHeightUpdate) {
                const finalHeight = tableDomNode.getAttribute('data-table-height') || tableDomNode.style.height;
                if (finalHeight) {
                  onHeightUpdate(finalHeight);
                }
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

// 指标列表格部分组件（使用 memo 优化性能）
interface MetricTableSectionProps {
  table: ReturnType<typeof useReactTable<TableRow>>;
  metrics: MetricInfo[];
  getColumnLetter: (index: number) => string;
  onHeaderHeightChange?: (height: number) => void;
  width?: string;
}

const MetricTableSection = memo(({ table, metrics, getColumnLetter, onHeaderHeightChange, width = '70%' }: MetricTableSectionProps) => {
  const headerRowRef = useRef<HTMLTableRowElement>(null);

  // 监听表头高度变化并通知父组件
  useEffect(() => {
    if (headerRowRef.current && onHeaderHeightChange) {
      const updateHeight = () => {
        const height = headerRowRef.current?.offsetHeight;
        if (height && height > 0) {
          onHeaderHeightChange(height);
        }
      };

      // 初始测量
      updateHeight();

      // 使用 ResizeObserver 监听高度变化
      const resizeObserver = new ResizeObserver(() => {
        updateHeight();
      });

      if (headerRowRef.current) {
        resizeObserver.observe(headerRowRef.current);
      }

      return () => {
        resizeObserver.disconnect();
      };
    }
  }, [onHeaderHeightChange, table, metrics]);

  const renderTableSection = (
    table: ReturnType<typeof useReactTable<TableRow>>,
    showMetrics: boolean,
    showFormulas: boolean,
    isFormulaSection: boolean = false
  ) => {
    return (
      <>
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
            >
              {/* 左上角空白单元格 */}
            </th>
            {/* 日期列不显示坐标（只在指标列部分显示） */}
            {!isFormulaSection && (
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
              >
                {/* 日期列上方空白 */}
              </th>
            )}
            {/* 指标列的坐标 */}
            {showMetrics && metrics.map((metric, index) => {
              const columnLetter = getColumnLetter(index);
              return (
                <th
                  key={`coord-${metric.columnKey}`}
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
            <tr key={headerGroup.id} ref={headerRowRef}>
              {/* 行坐标列 */}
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
              >
                {/* 行坐标列标题 */}
              </th>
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
                {/* 行坐标单元格 */}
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
      </>
    );
  };

  return (
    <div style={{
      width: width,
      overflowX: 'auto',
      overflowY: 'hidden',
      borderRight: '2px solid #d1d5db',
      flexShrink: 0,
    }}>
      <table
        style={{
          width: 'auto',
          borderCollapse: 'collapse',
          fontSize: '14px',
          tableLayout: 'auto',
        }}
      >
        {renderTableSection(table, true, false, false)}
      </table>
    </div>
  );
});

MetricTableSection.displayName = 'MetricTableSection';

// 计算列表格部分组件（使用 memo 优化性能）
interface FormulaTableSectionProps {
  table: ReturnType<typeof useReactTable<TableRow>>;
  formulaColumns: Array<{ name: string; formula: string }>;
  metrics: MetricInfo[];
  getColumnLetter: (index: number) => string;
  headerHeight?: number | null;
  width?: string;
}

const FormulaTableSection = memo(({ table, formulaColumns, metrics, getColumnLetter, headerHeight, width = '30%' }: FormulaTableSectionProps) => {
  const renderTableSection = (
    table: ReturnType<typeof useReactTable<TableRow>>,
    showMetrics: boolean,
    showFormulas: boolean,
    isFormulaSection: boolean = false
  ) => {
    return (
      <>
        <thead>
          {/* 列坐标行 */}
          <tr>
            {/* 公式列的坐标 */}
            {showFormulas && formulaColumns.map((formulaCol, index) => {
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
          {/* 表头行 - 计算列标题和日期列标题在同一行 */}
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
      </>
    );
  };

  return (
    <div style={{
      width: width,
      overflowX: 'auto',
      overflowY: 'hidden',
      flexShrink: 0,
    }}>
      <table
        style={{
          width: 'auto',
          borderCollapse: 'collapse',
          fontSize: '14px',
          tableLayout: 'auto',
        }}
      >
        {renderTableSection(table, false, true, true)}
      </table>
    </div>
  );
});

FormulaTableSection.displayName = 'FormulaTableSection';
