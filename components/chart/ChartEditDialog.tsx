/**
 * 图表编辑对话框组件
 * 
 * 用于编辑 Y 轴范围和年份的对话框
 */

'use client';

import { createPortal } from 'react-dom';
import type { EditingField } from '@/types/chart';

interface ChartEditDialogProps {
  editingField: EditingField;
  editInputValue: string;
  editYAxisMin: string;
  editYAxisMax: string;
  dialogPosition: { top: number; left: number };
  minInputRef: React.RefObject<HTMLInputElement | null>;
  maxInputRef: React.RefObject<HTMLInputElement | null>;
  yearInputRef: React.RefObject<HTMLInputElement | null>;
  setEditInputValue: (value: string) => void;
  setEditYAxisMin: (value: string) => void;
  setEditYAxisMax: (value: string) => void;
  handleEditSave: () => void;
  handleEditCancel: () => void;
}

export function ChartEditDialog({
  editingField,
  editInputValue,
  editYAxisMin,
  editYAxisMax,
  dialogPosition,
  minInputRef,
  maxInputRef,
  yearInputRef,
  setEditInputValue,
  setEditYAxisMin,
  setEditYAxisMax,
  handleEditSave,
  handleEditCancel,
}: ChartEditDialogProps) {
  if (!editingField || (editingField !== 'yAxisRange' && editingField !== 'startYear' && editingField !== 'endYear')) {
    return null;
  }

  const editDialogContent = (
    <div 
      className="fixed bg-white border-2 border-blue-500 rounded-lg shadow-lg p-3"
      style={{
        zIndex: 9999,
        top: `${dialogPosition.top}px`,
        left: `${dialogPosition.left}px`,
        transform: editingField === 'yAxisRange' ? 'translate(-50%, -50%)' : 'translateX(-50%)',
        minWidth: editingField === 'yAxisRange' ? '280px' : '200px'
      }}
    >
      {editingField === 'yAxisRange' ? (
        <>
          <div className="mb-3">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Y轴最大值:
            </label>
            <input
              ref={maxInputRef}
              type="text"
              value={editYAxisMax}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '' || /^-?\d*\.?\d*$/.test(value)) {
                  setEditYAxisMax(value);
                }
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleEditSave();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  handleEditCancel();
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              onFocus={(e) => {
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              placeholder="自动"
              className="block w-full rounded-md border-gray-300 shadow-sm text-sm mb-2"
            />
          </div>
          <div className="mb-3">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Y轴最小值:
            </label>
            <input
              ref={minInputRef}
              type="text"
              value={editYAxisMin}
              onChange={(e) => {
                const value = e.target.value;
                if (value === '' || /^-?\d*\.?\d*$/.test(value)) {
                  setEditYAxisMin(value);
                }
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleEditSave();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  handleEditCancel();
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              onFocus={(e) => {
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                if (e.nativeEvent) {
                  e.nativeEvent.stopImmediatePropagation();
                }
              }}
              autoFocus
              placeholder="自动"
              className="block w-full rounded-md border-gray-300 shadow-sm text-sm mb-2"
            />
          </div>
        </>
      ) : (
        <div className="mb-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {editingField === 'startYear' ? '起始年份:' : '结束年份:'}
          </label>
          <input
            ref={yearInputRef}
            type="text"
            value={editInputValue}
            onChange={(e) => {
              const value = e.target.value;
              if (value === '' || /^\d+$/.test(value)) {
                setEditInputValue(value);
              }
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.nativeEvent) {
                e.nativeEvent.stopImmediatePropagation();
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                handleEditSave();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                handleEditCancel();
              }
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.nativeEvent) {
                e.nativeEvent.stopImmediatePropagation();
              }
            }}
            onFocus={(e) => {
              e.stopPropagation();
              if (e.nativeEvent) {
                e.nativeEvent.stopImmediatePropagation();
              }
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
              if (e.nativeEvent) {
                e.nativeEvent.stopImmediatePropagation();
              }
            }}
            autoFocus
            className="block w-full rounded-md border-gray-300 shadow-sm text-sm mb-2"
          />
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleEditCancel();
          }}
          className="px-3 py-1 bg-gray-200 hover:bg-gray-300 rounded text-sm"
        >
          取消
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleEditSave();
          }}
          className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded text-sm"
        >
          保存
        </button>
      </div>
    </div>
  );

  return typeof window !== 'undefined' ? createPortal(editDialogContent, document.body) : null;
}

