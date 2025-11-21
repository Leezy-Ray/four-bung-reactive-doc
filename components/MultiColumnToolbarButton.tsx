'use client';

import React from 'react';
import type { CustomToolbarItemProps } from './CustomToolbarContainer';

interface MultiColumnToolbarButtonProps extends CustomToolbarItemProps {
  onClick: () => void;
}

/**
 * 多列布局工具栏按钮组件
 * 点击后打开多列布局配置对话框
 */
export default function MultiColumnToolbarButton({ onClick }: MultiColumnToolbarButtonProps) {
  return (
    <button
      className="ql-multi-column"
      type="button"
      onClick={onClick}
      title="插入多列布局"
      aria-label="插入多列布局"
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
        <path d="M3,3H11V11H3V3M13,3H21V11H13V3M3,13H11V21H3V13M13,13H21V21H13V13Z"/>
      </svg>
    </button>
  );
}

