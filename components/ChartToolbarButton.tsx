'use client';

import React from 'react';
import type { CustomToolbarItemProps } from './CustomToolbarContainer';

interface ChartToolbarButtonProps extends CustomToolbarItemProps {
  onClick: () => void;
}

/**
 * 图表工具栏按钮组件
 * 点击后打开图表配置对话框
 */
export default function ChartToolbarButton({ onClick }: ChartToolbarButtonProps) {
  return (
    <button
      className="ql-chart"
      type="button"
      onClick={onClick}
      title="插入图表"
      aria-label="插入图表"
      style={{
        width: '24px',
        height: '24px',
        minHeight: '24px',
        maxHeight: '24px',
        padding: '2px',
        margin: '0 2px',
        border: '1px solid #ccc',
        borderRadius: '3px',
        background: 'white',
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'background-color 0.2s',
        verticalAlign: 'middle',
        boxSizing: 'border-box',
        lineHeight: '1',
        flexShrink: 0,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = '#f0f0f0';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = 'white';
      }}
    >
      <svg viewBox="0 0 24 24" style={{ width: '16px', height: '16px', fill: 'currentColor' }}>
        <path d="M3,3V21H21V19H5V3H3M7,17H9V10H7V17M11,17H13V6H11V17M15,17H17V13H15V17Z"/>
      </svg>
    </button>
  );
}

