'use client';

import React, { useCallback } from 'react';
import type { CustomToolbarItemProps } from './CustomToolbarContainer';

interface EditViewToggleProps extends CustomToolbarItemProps {
  isEditMode: boolean;
  onModeChange: (isEditMode: boolean) => void;
}

/**
 * 编辑/查看模式切换按钮组件
 * 直接渲染按钮，通过 CustomToolbarContainer 的 Portal 渲染到工具栏
 */
export default function EditViewToggle({ 
  quillInstance, 
  isEditMode, 
  onModeChange 
}: EditViewToggleProps) {
  console.log('EditViewToggle rendered', { isEditMode, hasQuill: !!quillInstance, hasOnModeChange: !!onModeChange });

  // 切换模式的函数
  const toggleEditViewMode = useCallback(() => {
    if (!quillInstance) {
      return;
    }

    const newMode = !isEditMode;
    
    // 使用 Quill API 控制编辑/查看模式
    if (newMode) {
      quillInstance.enable(true);
    } else {
      quillInstance.disable();
    }
    
    // 通知父组件状态变化
    onModeChange(newMode);
    
    // 触发自定义事件，通知所有 Blot 更新
    const editor = quillInstance.root as HTMLElement;
    if (editor) {
      const event = new CustomEvent('quill-editor-mode-change', { 
        detail: { editable: newMode } 
      });
      editor.dispatchEvent(event);
    }
  }, [quillInstance, isEditMode, onModeChange]);

  return (
    <button
      className="ql-edit-view-toggle"
      type="button"
      id="ql-edit-view-toggle-button"
      onClick={toggleEditViewMode}
      data-mode={isEditMode ? 'edit' : 'view'}
      title={isEditMode ? '切换到查看模式' : '切换到编辑模式'}
      aria-label={isEditMode ? '切换到查看模式' : '切换到编辑模式'}
      style={{
        width: '28px',
        height: '28px',
        padding: '4px',
        margin: '0 4px',
        border: '1px solid #ccc',
        borderRadius: '3px',
        background: 'white',
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'background-color 0.2s',
      }}
    >
      {isEditMode ? (
        <svg viewBox="0 0 24 24" style={{ width: '18px', height: '18px', fill: 'currentColor' }}>
          <path d="M3,17.25V21H6.75L17.81,9.94L14.06,6.19L3,17.25M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.94L14.06,6.19L3,17.25Z"/>
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" style={{ width: '18px', height: '18px', fill: 'currentColor' }}>
          <path d="M12,1A3,3 0 0,1 15,4V6H16A2,2 0 0,1 18,8V16A2,2 0 0,1 16,18H2A2,2 0 0,1 0,16V8A2,2 0 0,1 2,6H3V4A3,3 0 0,1 6,1H12M12,3H6A1,1 0 0,0 5,4V6H13V4A1,1 0 0,0 12,3Z"/>
        </svg>
      )}
    </button>
  );
}

