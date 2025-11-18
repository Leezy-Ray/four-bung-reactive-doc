'use client';

import React from 'react';
import type { CustomToolbarItemProps } from './CustomToolbarContainer';

/**
 * 文件工具栏按钮组件
 * 点击后打开文件上传对话框
 */
export default function FileToolbarButton({ onClick }: CustomToolbarItemProps) {
  return (
    <button
      onClick={onClick}
      className="ql-file"
      title="插入文件"
      aria-label="插入文件"
      type="button"
    >
      <svg viewBox="0 0 18 18" style={{ width: '18px', height: '18px' }}>
        <path d="M5 2h8l3 3v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zm1 2v12h10V6h-3V4H6z" fill="currentColor" />
      </svg>
    </button>
  );
}

