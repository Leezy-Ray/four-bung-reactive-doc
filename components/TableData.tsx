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
import { useTableData } from '@/hooks/useTableData';
import TableConfigDialog from './TableConfigDialog';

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
  // 使用 SWR 获取表格数据（自动缓存和去重，避免重复请求）
  const { data: rawData, metrics, loading, error } = useTableData({
    metricIds,
    startDate,
    endDate,
  });

  const [sorting, setSorting] = useState<SortingState>([]);
  const [localFormulaColumns, setLocalFormulaColumns] = useState<Array<{ name: string; formula: string }>>(formulaColumns || []);
  const [showFormulaDialog, setShowFormulaDialog] = useState(false);
  const [showConfigMenu, setShowConfigMenu] = useState(false); // 配置菜单显示状态
  const [newFormula, setNewFormula] = useState('');
  const [isFormulaEditing, setIsFormulaEditing] = useState(false); // 是否在编辑公式模式
  const [metricHeaderHeight, setMetricHeaderHeight] = useState<number | null>(null); // 指标列表头高度
  const [metricColumnWidth, setMetricColumnWidth] = useState(70); // 指标列宽度百分比，初始为 70%
  const [isHovered, setIsHovered] = useState(false); // 容器 hover 状态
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

  // 计算公式列的数据（使用 useMemo 避免重复计算）
  const data = useMemo(() => {
    if (rawData.length === 0) return rawData;
    
    // 如果没有公式列，直接返回原始数据
    if (stableFormulaColumns.length === 0) return rawData;

    // 计算公式列的值
    return rawData.map((row, rowIndex) => {
      const newRow = { ...row };
      
      stableFormulaColumns.forEach(formulaCol => {
        try {
          // 解析公式，获取使用的指标索引
          const { parsedFormula, metricIndices } = parseFormula(
            formulaCol.formula,
            metricIds.length,
            rawData.length
          );
          
          // 获取指标值（用于单独的指标引用，如 A, B, C）
          const values = metricIndices.map(idx => {
            const metric = metrics[idx];
            if (!metric) return null;
            const value = row[metric.columnKey];
            return value !== null && value !== undefined ? parseFloat(String(value)) : null;
          });
          
          // 准备所有行的数据（用于单元格引用，如 A1, B2）
          const allRowsData = rawData.map(r => {
            const rowData: Record<string, number | null> = {};
            metrics.forEach((metric: MetricInfo) => {
              const val = r[metric.columnKey];
              rowData[metric.columnKey] = val !== null && val !== undefined ? parseFloat(String(val)) : null;
            });
            return rowData;
          });
          
          // 当前行数据
          const currentRowData: Record<string, number | null> = {};
          metrics.forEach((metric: MetricInfo) => {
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
            metrics
          );
          newRow[formulaCol.name] = calculatedValue;
        } catch (err) {
          console.error(`Error calculating formula ${formulaCol.name}:`, err);
          newRow[formulaCol.name] = null;
        }
      });
      
      return newRow;
    });
  }, [rawData, stableFormulaColumns, metrics, metricIds.length]);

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
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        width: '100%',
        height,
        overflow: 'hidden',  // 改为 hidden，让内部表格区域处理滚动
        border: '1px solid #e5e7eb',
        borderRadius: '8px',
        backgroundColor: 'white',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* 右上角工具栏 - hover 时显示 */}
      <div
        style={{
          position: 'absolute',
          top: '8px',
          right: '8px',
          zIndex: 20,
          display: 'flex',
          gap: '8px',
          opacity: isHovered || showFormulaDialog || showConfigMenu ? 1 : 0,
          transition: 'opacity 0.2s ease',
          pointerEvents: isHovered || showFormulaDialog || showConfigMenu ? 'auto' : 'none',
        }}
      >
        {/* 配置按钮 */}
        <button
          onClick={() => setShowConfigMenu(true)}
          style={{
            padding: '6px 10px',
            fontSize: '12px',
            backgroundColor: '#6b7280',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#4b5563';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#6b7280';
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          配置
        </button>
        {/* 添加计算列按钮 */}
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

      {/* 配置对话框 */}
      <TableConfigDialog
        open={showConfigMenu}
        onClose={() => setShowConfigMenu(false)}
        onInsert={(newConfig) => {
          // 更新表格配置
          if (onConfigUpdate) {
            onConfigUpdate({
              metricIds: newConfig.metricIds,
              startDate: newConfig.startDate,
              endDate: newConfig.endDate,
              formulaColumns: stableFormulaColumns,
            });
          }
        }}
        centerMode={true}
        editMode={true}
        initialMetricIds={metricIds}
        initialStartDate={startDate}
        initialEndDate={endDate}
      />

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
        flex: 1,  // 使用 flex: 1 自动填满剩余空间
        minHeight: 0,  // 允许 flex 子元素收缩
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
              
              // 获取两个表格区域的 DOM 元素
              const metricSection = container.querySelector('[data-table-section="metric"]') as HTMLElement;
              const formulaSection = container.querySelector('[data-table-section="formula"]') as HTMLElement;
              if (!metricSection || !formulaSection) return;
              
              const startX = e.clientX;
              const containerWidth = container.clientWidth;
              const startMetricWidth = metricColumnWidth;
              
              // 用于 requestAnimationFrame 的变量
              let pendingUpdate = false;
              let latestMetricWidth = startMetricWidth;
              
              const handleMouseMove = (e: MouseEvent) => {
                const deltaX = e.clientX - startX;
                const deltaPercent = (deltaX / containerWidth) * 100;
                latestMetricWidth = Math.max(20, Math.min(80, startMetricWidth + deltaPercent));
                
                // 使用 requestAnimationFrame 进行节流，直接操作 DOM 而不是更新状态
                if (!pendingUpdate) {
                  pendingUpdate = true;
                  requestAnimationFrame(() => {
                    // 直接更新 DOM 样式，避免触发 React 重新渲染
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
                
                // 只在拖拽结束时更新 React 状态
                setMetricColumnWidth(latestMetricWidth);
              };
              
              document.addEventListener('mousemove', handleMouseMove);
              document.addEventListener('mouseup', handleMouseUp);
              document.body.style.cursor = 'col-resize';
              document.body.style.userSelect = 'none';
            }}
            style={{
              width: '8px',  // 增加宽度，更容易点击
              backgroundColor: 'transparent',
              cursor: 'col-resize',
              flexShrink: 0,
              position: 'sticky',  // 改为 sticky，确保始终可见
              top: 0,
              alignSelf: 'stretch',  // 填满整个高度
              zIndex: 100,  // 增加 zIndex，确保在表格内容之上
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
            
            // 获取容器的当前实际高度（从 DOM 直接读取）
            const containerRect = containerRef.current?.getBoundingClientRect();
            const startY = e.clientY;
            const startHeight = containerRect?.height || parseInt(height.replace('px', '') || '400');
            
            // 拖拽过程中的临时高度（只更新内部容器，不触碰 Quill DOM）
            let currentHeight = startHeight;
            
            const handleMouseMove = (e: MouseEvent) => {
              const deltaY = e.clientY - startY;
              currentHeight = Math.max(200, Math.min(2000, startHeight + deltaY));
              const newHeightStr = `${currentHeight}px`;
              
              // 【关键】只更新内部 React 容器的样式，不修改 tableDomNode
              // 这样 Quill 的 MutationObserver 不会检测到变化，避免触发重新渲染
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
              
              // 【关键】只在拖拽结束时更新 Quill DOM 节点
              // 这样 Quill 只会检测到一次变化，而不是每次鼠标移动都检测
              if (tableDomNode) {
                tableDomNode.setAttribute('data-table-height', finalHeightStr);
                tableDomNode.style.height = finalHeightStr;
                tableDomNode.style.minHeight = finalHeightStr;
                tableDomNode.style.maxHeight = finalHeightStr;
              }
              
              // 通知 TableBlot 保存高度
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
    <div 
      data-table-section="metric"
      style={{
        width: width,
        overflowX: 'auto',
        overflowY: 'visible',  // 改为 visible，让外层容器处理垂直滚动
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
    <div 
      data-table-section="formula"
      style={{
        width: width,
        overflowX: 'auto',
        overflowY: 'visible',  // 改为 visible，让外层容器处理垂直滚动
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
