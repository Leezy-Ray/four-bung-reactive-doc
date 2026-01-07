'use client';

import type { FormulaColumn } from '@/types/table';

interface TableToolbarProps {
  isHovered: boolean;
  showFormulaDialog: boolean;
  showConfigMenu: boolean;
  onConfigClick: () => void;
  onFormulaClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  formulaColumns: FormulaColumn[];
  onRemoveFormula: (index: number) => void;
}

export default function TableToolbar({
  isHovered,
  showFormulaDialog,
  showConfigMenu,
  onConfigClick,
  onFormulaClick,
  formulaColumns,
  onRemoveFormula,
}: TableToolbarProps) {
  return (
    <>
      {/* 右上角工具栏 */}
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
          onClick={onConfigClick}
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
          onClick={onFormulaClick}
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

      {/* 已添加的公式列列表 */}
      {formulaColumns.length > 0 && (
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
          {formulaColumns.map((formulaCol, index) => (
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
                onClick={() => onRemoveFormula(index)}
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
    </>
  );
}

