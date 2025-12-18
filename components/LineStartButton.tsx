'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { TooltipOption } from './SlashCommandTooltip';
import { defaultTooltipOptions } from './SlashCommandTooltip';

/**
 * LineStartButton 组件的 Props
 */
interface LineStartButtonProps {
  /**
   * Quill 实例
   */
  quillInstance: any;
  /**
   * 选项点击回调
   * @param option 被点击的选项
   * @param newIndex 插入位置
   */
  onOptionClick?: (option: TooltipOption, newIndex: number) => void;
  /**
   * 显示图表对话框回调
   */
  onShowChartDialog?: () => void;
  /**
   * 显示多列布局对话框回调
   */
  onShowMultiColumnDialog?: () => void;
  /**
   * 显示文件上传对话框回调
   */
  onShowFileUploadDialog?: () => void;
  /**
   * 显示表格对话框回调
   */
  onShowTableDialog?: () => void;
  /**
   * 自定义选项列表（可选，默认使用内置选项）
   */
  options?: TooltipOption[];
}


/**
 * 行首 '+' 按钮组件
 * 
 * 当鼠标 hover 到行首时显示 '+' 按钮，点击后显示命令菜单
 */
export default function LineStartButton({
  quillInstance,
  onOptionClick,
  onShowChartDialog,
  onShowMultiColumnDialog,
  onShowFileUploadDialog,
  onShowTableDialog,
  options = defaultTooltipOptions,
}: LineStartButtonProps) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [showButton, setShowButton] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const [buttonPosition, setButtonPosition] = useState({ x: 0, y: 0 });
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const [currentLineIndex, setCurrentLineIndex] = useState<number>(-1);

  // 检查位置是否在行首
  const isLineStart = (index: number): boolean => {
    if (!quillInstance) return false;
    if (index === 0) return true; // 文档开始
    
    // 检查前一个字符是否是换行符
    const textBefore = quillInstance.getText(index - 1, 1);
    return textBefore === '\n';
  };

  // 获取行首的索引位置
  const getLineStartIndex = (index: number): number => {
    if (!quillInstance) return -1;
    
    // 如果当前位置就是行首，直接返回
    if (isLineStart(index)) {
      return index;
    }
    
    // 向前查找换行符
    const text = quillInstance.getText();
    for (let i = index - 1; i >= 0; i--) {
      if (text[i] === '\n') {
        return i + 1;
      }
    }
    
    // 如果没找到换行符，说明是第一行
    return 0;
  };

  // 根据鼠标位置获取最近的文本索引
  const getIndexFromPoint = (x: number, y: number): number | null => {
    if (!quillInstance) return null;
    
    try {
      const container = quillInstance.container;
      if (!container) return null;
      
      const editorElement = container.querySelector('.ql-editor') as HTMLElement;
      if (!editorElement) return null;
      
      // 获取编辑器相对于视口的位置
      const editorRect = editorElement.getBoundingClientRect();
      const relativeY = y - editorRect.top;
      
      // 使用更精确的方法：从文档开始查找，找到鼠标 Y 坐标所在的行
      const text = quillInstance.getText();
      let bestIndex = 0;
      let minDistance = Infinity;
      
      // 优化查找：使用较小的步长，但不要太小导致性能问题
      const searchStep = Math.max(1, Math.min(10, Math.floor(text.length / 50)));
      
      // 从文档开始，逐步查找最接近鼠标 Y 坐标的行
      for (let i = 0; i <= text.length; i += searchStep) {
        try {
          const bounds = quillInstance.getBounds(i);
          if (bounds) {
            // 计算到鼠标 Y 坐标的距离
            const distance = Math.abs(bounds.top - relativeY);
            
            // 如果这一行在鼠标 Y 坐标范围内（在行的上下边界内）
            if (relativeY >= bounds.top && relativeY <= bounds.top + bounds.height) {
              // 找到鼠标所在的行，返回这个索引
              return i;
            }
            
            // 记录最接近的位置（用于回退）
            if (distance < minDistance) {
              minDistance = distance;
              bestIndex = i;
            }
            
            // 如果已经超过目标位置很多，可以提前退出
            if (bounds.top > relativeY + 50) {
              break;
            }
          }
        } catch (e) {
          // 某些索引可能无效，继续查找
          continue;
        }
      }
      
      // 如果没有找到精确匹配，返回最接近的位置
      if (minDistance < 50) {
        return bestIndex;
      }
      
      return null;
    } catch (e) {
      return null;
    }
  };

  // 处理选项点击
  const handleOptionClick = (option: TooltipOption) => {
    if (!quillInstance) return;

    const insertIndex = currentLineIndex >= 0 ? currentLineIndex : 0;
    setShowTooltip(false);
    setShowButton(false);

    // 如果有自定义回调，先调用它
    if (onOptionClick) {
      onOptionClick(option, insertIndex);
      return;
    }

    // 默认处理逻辑（与 SlashCommandTooltip 相同）
    if (option.format === 'image') {
      const input = document.createElement('input');
      input.setAttribute('type', 'file');
      input.setAttribute('accept', 'image/*');
      input.style.display = 'none';
      input.onchange = (e: any) => {
        const file = e.target.files?.[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (event: any) => {
            const imageUrl = event.target.result;
            quillInstance.insertEmbed(insertIndex, 'image', imageUrl, 'user');
            quillInstance.setSelection(insertIndex + 1, 0);
          };
          reader.readAsDataURL(file);
        }
        document.body.removeChild(input);
      };
      document.body.appendChild(input);
      input.click();
    } else if (option.format === 'chart') {
      onShowChartDialog?.();
    } else if (option.format === 'multi-column') {
      onShowMultiColumnDialog?.();
    } else if (option.format === 'file') {
      if (onShowFileUploadDialog) {
        onShowFileUploadDialog();
      } else {
        const event = new CustomEvent('quill-show-file-upload-dialog');
        quillInstance.root.dispatchEvent(event);
      }
    } else if (option.format === 'table') {
      onShowTableDialog?.();
    } else if (option.format === 'header') {
      quillInstance.format('header', option.value, 'user');
      quillInstance.setSelection(insertIndex, 0);
    } else if (option.format === 'list') {
      quillInstance.format('list', option.value, 'user');
      quillInstance.setSelection(insertIndex, 0);
    } else {
      quillInstance.format(option.format, option.value, 'user');
      quillInstance.setSelection(insertIndex, 0);
    }
  };

  useEffect(() => {
    if (!quillInstance) return;

    const container = quillInstance.container;
    if (!container) return;

    const editorElement = container.querySelector('.ql-editor') as HTMLElement;
    if (!editorElement) return;

    // 处理鼠标移动
    const handleMouseMove = (e: MouseEvent) => {
      const mouseX = e.clientX;
      const mouseY = e.clientY;
      
      // 检查鼠标是否在按钮区域内（使用坐标检查，更可靠）
      if (buttonRef.current) {
        const buttonRect = buttonRef.current.getBoundingClientRect();
        // 扩大检测区域，包括按钮周围的小范围
        const padding = 10;
        if (mouseX >= buttonRect.left - padding && mouseX <= buttonRect.right + padding &&
            mouseY >= buttonRect.top - padding && mouseY <= buttonRect.bottom + padding) {
          // 鼠标在按钮附近，保持显示
          if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
          }
          return;
        }
      }
      
      // 检查鼠标是否在菜单上
      if (tooltipRef.current) {
        const tooltipRect = tooltipRef.current.getBoundingClientRect();
        if (mouseX >= tooltipRect.left && mouseX <= tooltipRect.right &&
            mouseY >= tooltipRect.top && mouseY <= tooltipRect.bottom) {
          // 如果鼠标在菜单上，保持显示
          if (hoverTimeoutRef.current) {
            clearTimeout(hoverTimeoutRef.current);
          }
          return;
        }
      }

      // 清除之前的定时器
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }

      // 检查鼠标是否在编辑器内
      const editorRect = editorElement.getBoundingClientRect();

      // 检查是否在编辑器内（包括左侧按钮区域）
      const isInEditor = mouseX >= editorRect.left - 50 && 
                         mouseX <= editorRect.right &&
                         mouseY >= editorRect.top && 
                         mouseY <= editorRect.bottom;

      if (isInEditor) {
        // 获取鼠标位置对应的文本索引
        const index = getIndexFromPoint(mouseX, mouseY);
        
        if (index !== null) {
          // 获取该行的行首索引
          const lineStartIndex = getLineStartIndex(index);
          
          if (lineStartIndex >= 0) {
            // 立即显示按钮，不延迟
            try {
              // 获取行首位置的 bounds
              const bounds = quillInstance.getBounds(lineStartIndex);
              if (bounds) {
                const editorRect = editorElement.getBoundingClientRect();
                // 按钮显示在行首左侧，垂直居中对齐行高
                // 确保按钮在编辑器左侧，不会覆盖编辑器内容
                // 按钮位置：更靠近光标位置（往右移动，更靠近编辑器内容）
                const buttonX = Math.min(editorRect.left - 10, editorRect.left + bounds.left - 20); // 更靠近行首，但确保在编辑器左侧
                const buttonY = editorRect.top + bounds.top + bounds.height / 2 - 12;
                
                setButtonPosition({
                  x: buttonX,
                  y: buttonY,
                });
                setCurrentLineIndex(lineStartIndex);
                setShowButton(true);
              }
            } catch (e) {
              // 忽略错误
            }
            return;
          }
        }
      }

      // 如果不在编辑器内，延迟隐藏按钮
      hoverTimeoutRef.current = setTimeout(() => {
        setShowButton(false);
        setShowTooltip(false);
      }, 200);
    };

    // 处理鼠标离开编辑器
    const handleMouseLeave = (e: MouseEvent) => {
      // 检查鼠标是否移动到按钮上
      if (buttonRef.current) {
        const buttonRect = buttonRef.current.getBoundingClientRect();
        const padding = 10;
        if (e.clientX >= buttonRect.left - padding && e.clientX <= buttonRect.right + padding &&
            e.clientY >= buttonRect.top - padding && e.clientY <= buttonRect.bottom + padding) {
          // 鼠标移动到按钮上，不隐藏
          return;
        }
      }
      
      // 检查鼠标是否移动到菜单上
      if (tooltipRef.current) {
        const tooltipRect = tooltipRef.current.getBoundingClientRect();
        if (e.clientX >= tooltipRect.left && e.clientX <= tooltipRect.right &&
            e.clientY >= tooltipRect.top && e.clientY <= tooltipRect.bottom) {
          // 鼠标移动到菜单上，不隐藏
          return;
        }
      }
      
      // 延迟隐藏，给鼠标时间移动到按钮上
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
      hoverTimeoutRef.current = setTimeout(() => {
        setShowButton(false);
        setShowTooltip(false);
      }, 200);
    };

    // 处理滚动事件，更新按钮位置
    const handleScroll = () => {
      if (showButton && currentLineIndex >= 0) {
        try {
          const bounds = quillInstance.getBounds(currentLineIndex);
          if (bounds) {
            const editorRect = editorElement.getBoundingClientRect();
            // 确保按钮在编辑器左侧，不会覆盖编辑器内容
            // 按钮位置：更靠近光标位置（往右移动，更靠近编辑器内容）
            const buttonX = Math.min(editorRect.left - 10, editorRect.left + bounds.left - 20); // 更靠近行首，但确保在编辑器左侧
            const buttonY = editorRect.top + bounds.top + bounds.height / 2 - 12;
            setButtonPosition({
              x: buttonX,
              y: buttonY,
            });
          }
        } catch (e) {
          // 忽略错误
        }
      }
    };


    // 点击编辑器外部时隐藏菜单
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      
      // 检查是否点击在编辑器内
      const container = quillInstance.container;
      const editorElement = container?.querySelector('.ql-editor') as HTMLElement;
      if (editorElement && editorElement.contains(target)) {
        // 点击在编辑器内，不处理（让编辑器正常处理点击）
        return;
      }
      
      // 点击在编辑器外部，隐藏菜单
      if (tooltipRef.current && !tooltipRef.current.contains(target)) {
        if (buttonRef.current && !buttonRef.current.contains(target)) {
          setShowTooltip(false);
        }
      }
    };

    // 添加事件监听器
    editorElement.addEventListener('mousemove', handleMouseMove);
    editorElement.addEventListener('mouseleave', handleMouseLeave);
    editorElement.addEventListener('scroll', handleScroll);
    document.addEventListener('mousedown', handleClickOutside);

    // 清理函数
    return () => {
      editorElement.removeEventListener('mousemove', handleMouseMove);
      editorElement.removeEventListener('mouseleave', handleMouseLeave);
      editorElement.removeEventListener('scroll', handleScroll);
      document.removeEventListener('mousedown', handleClickOutside);
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, [quillInstance, showButton, currentLineIndex]);

  // 处理按钮点击（使用 React 事件）
  const handleButtonClickReact = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentLineIndex >= 0) {
      try {
        // 菜单显示在 '+' 按钮的右边
        const menuX = buttonPosition.x + 28; // 按钮宽度 24px + 间距 4px
        const menuY = buttonPosition.y;
        
        // 边界检查：确保菜单不会超出视口
        const menuWidth = 500; // 菜单预估宽度（横向布局）
        const menuHeight = 50; // 菜单预估高度（横向布局，单行）
        
        let finalMenuX = menuX;
        let finalMenuY = menuY;
        
        // 如果菜单会超出右边界，显示在按钮左侧
        if (menuX + menuWidth > window.innerWidth) {
          finalMenuX = buttonPosition.x - menuWidth - 4;
        }
        
        // 如果菜单会超出下边界，向上调整
        if (menuY + menuHeight > window.innerHeight) {
          finalMenuY = window.innerHeight - menuHeight - 10;
        }
        
        // 确保菜单不会超出左边界
        if (finalMenuX < 0) {
          finalMenuX = 10;
        }
        
        // 确保菜单不会超出上边界
        if (finalMenuY < 0) {
          finalMenuY = 10;
        }
        
        setTooltipPosition({
          x: finalMenuX,
          y: finalMenuY,
        });
        setShowTooltip(true);
      } catch (e) {
        // 忽略错误
      }
    }
  };

  return (
    <>
      {/* '+' 按钮 */}
      {showButton && (
        <div
          ref={buttonRef}
          onClick={handleButtonClickReact}
          style={{
            position: 'fixed',
            left: `${buttonPosition.x}px`,
            top: `${buttonPosition.y}px`,
            width: '24px',
            height: '24px',
            backgroundColor: 'transparent',
            color: '#9ca3af', // 浅灰色
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            fontSize: '18px',
            fontWeight: 'bold',
            zIndex: 10000, // 提高 z-index，确保按钮在最上层
            boxShadow: 'none',
            transition: 'background-color 0.2s, color 0.2s',
            userSelect: 'none',
            pointerEvents: 'auto', // 确保可以接收鼠标事件
          }}
          onMouseEnter={(e) => {
            // 鼠标进入按钮时保持显示
            e.stopPropagation();
            if (hoverTimeoutRef.current) {
              clearTimeout(hoverTimeoutRef.current);
            }
            // hover 时背景变为灰色
            e.currentTarget.style.backgroundColor = '#e5e7eb';
            e.currentTarget.style.color = '#6b7280';
          }}
          onMouseLeave={(e) => {
            // 鼠标离开按钮时，检查是否移动到编辑器内
            e.stopPropagation();
            if (hoverTimeoutRef.current) {
              clearTimeout(hoverTimeoutRef.current);
            }
            // 离开时恢复样式
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.color = '#9ca3af';
            // 延迟隐藏，给鼠标时间移动到编辑器内
            hoverTimeoutRef.current = setTimeout(() => {
              // 检查鼠标是否在编辑器内
              const container = quillInstance.container;
              const editorElement = container?.querySelector('.ql-editor') as HTMLElement;
              if (editorElement) {
                const editorRect = editorElement.getBoundingClientRect();
                // 如果鼠标不在编辑器内，才隐藏按钮
                // 这里无法直接获取鼠标位置，所以延迟隐藏
                setShowButton(false);
                setShowTooltip(false);
              }
            }, 300);
          }}
          onMouseDown={(e) => {
            // 只在真正点击按钮时才阻止事件传播
            e.stopPropagation();
          }}
        >
          +
        </div>
      )}

      {/* 菜单 Tooltip */}
      {showTooltip && (
        <div
          ref={tooltipRef}
          onMouseEnter={() => {
            // 鼠标进入菜单时保持显示
            if (hoverTimeoutRef.current) {
              clearTimeout(hoverTimeoutRef.current);
            }
          }}
          onMouseLeave={() => {
            // 鼠标离开菜单时延迟隐藏
            if (hoverTimeoutRef.current) {
              clearTimeout(hoverTimeoutRef.current);
            }
            hoverTimeoutRef.current = setTimeout(() => {
              setShowTooltip(false);
            }, 200);
          }}
          style={{
            position: 'fixed',
            left: `${tooltipPosition.x}px`,
            top: `${tooltipPosition.y}px`,
            backgroundColor: 'white',
            border: '1px solid #ccc',
            borderRadius: '4px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
            padding: '8px',
            display: 'flex',
            flexDirection: 'row', // 横向布局
            flexWrap: 'wrap',
            gap: '4px',
            minWidth: '120px',
            zIndex: 10001, // 菜单的 z-index 应该比按钮更高
          }}
        >
          {options.map((option) => (
            <button
              key={option.id}
              onClick={() => handleOptionClick(option)}
              style={{
                background: 'none',
                border: 'none',
                padding: '6px 8px',
                textAlign: 'center',
                cursor: 'pointer',
                fontSize: '14px',
                borderRadius: '3px',
                whiteSpace: 'nowrap',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#f0f0f0';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

