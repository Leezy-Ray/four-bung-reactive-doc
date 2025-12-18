'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * Tooltip 选项类型
 */
export interface TooltipOption {
  id: string;
  label: string;
  format: string;
  value: any;
}

/**
 * SlashCommandTooltip 组件的 Props
 */
interface SlashCommandTooltipProps {
  /**
   * Quill 实例
   */
  quillInstance: any;
  /**
   * 选项点击回调
   * @param option 被点击的选项
   * @param newIndex 删除 '/' 后的新索引位置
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
 * 默认的 tooltip 选项
 */
export const defaultTooltipOptions: TooltipOption[] = [
  { id: 'h1', label: 'H1', format: 'header', value: 1 },
  { id: 'h2', label: 'H2', format: 'header', value: 2 },
  { id: 'h3', label: 'H3', format: 'header', value: 3 },
  { id: 'h4', label: 'H4', format: 'header', value: 4 },
  { id: 'list', label: '列表', format: 'list', value: 'bullet' },
  { id: 'image', label: '图片', format: 'image', value: true },
  { id: 'chart', label: '图表', format: 'chart', value: true },
  { id: 'multi-column', label: '多列布局', format: 'multi-column', value: true },
  { id: 'file', label: '文件', format: 'file', value: true },
  { id: 'table', label: '表格', format: 'table', value: true },
];

/**
 * Slash 命令 Tooltip 组件
 * 
 * 当用户输入 '/' 时显示命令菜单，支持快速插入格式和内容
 */
export default function SlashCommandTooltip({
  quillInstance,
  onOptionClick,
  onShowChartDialog,
  onShowMultiColumnDialog,
  onShowFileUploadDialog,
  onShowTableDialog,
  options = defaultTooltipOptions,
}: SlashCommandTooltipProps) {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const slashIndexRef = useRef<number>(-1); // 记录 '/' 字符的位置
  const [showTooltip, setShowTooltip] = useState(false);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });

  // 处理选项点击
  const handleOptionClick = (option: TooltipOption) => {
    if (!quillInstance) return;

    // 使用记录的 '/' 字符位置删除
    const deleteIndex = slashIndexRef.current;

    // 验证位置是否有效
    if (deleteIndex < 0) {
      setShowTooltip(false);
      return;
    }

    // 先重置状态，避免 textChangeHandlerForSlash 处理
    slashIndexRef.current = -1;
    setShowTooltip(false);

    // 获取当前位置，验证 '/' 字符是否存在
    const currentRange = quillInstance.getSelection(true);
    if (!currentRange) {
      return;
    }

    // 验证 '/' 字符是否还在预期位置
    const textAtPosition = quillInstance.getText(deleteIndex, 1);
    if (textAtPosition !== '/') {
      // '/' 字符不在预期位置，可能已经被删除或移动
      return;
    }

    // 删除'/'字符
    quillInstance.deleteText(deleteIndex, 1);

    // 更新光标位置（删除'/'后，光标应该在原位置前移1位）
    const newIndex = deleteIndex;

    // 如果有自定义回调，先调用它
    if (onOptionClick) {
      onOptionClick(option, newIndex);
      return;
    }

    // 默认处理逻辑
    if (option.format === 'image') {
      // 对于图片，使用 Quill 官方的 image 格式
      // 创建一个临时的文件输入框让用户选择图片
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
            // 使用 Quill 官方的 image 插入方式
            quillInstance.insertEmbed(newIndex, 'image', imageUrl, 'user');
            quillInstance.setSelection(newIndex + 1, 0);
          };
          reader.readAsDataURL(file);
        }
        document.body.removeChild(input);
      };
      document.body.appendChild(input);
      input.click();
    } else if (option.format === 'chart') {
      // 对于图表，打开配置对话框
      onShowChartDialog?.();
    } else if (option.format === 'multi-column') {
      // 对于多列布局，打开配置对话框
      onShowMultiColumnDialog?.();
    } else if (option.format === 'file') {
      // 对于文件，打开文件上传对话框
      // 优先使用回调函数，如果没有则触发自定义事件
      if (onShowFileUploadDialog) {
        onShowFileUploadDialog();
      } else {
        // 触发自定义事件，让 QuillEditor 监听并显示对话框
        const event = new CustomEvent('quill-show-file-upload-dialog');
        quillInstance.root.dispatchEvent(event);
      }
    } else if (option.format === 'table') {
      // 对于表格，打开配置对话框
      onShowTableDialog?.();
    } else if (option.format === 'header') {
      // 对于标题格式，需要应用到当前行/块
      quillInstance.format('header', option.value, 'user');
      quillInstance.setSelection(newIndex, 0);
    } else if (option.format === 'list') {
      // 对于列表格式，应用到当前块
      quillInstance.format('list', option.value, 'user');
      quillInstance.setSelection(newIndex, 0);
    } else {
      // 其他格式（如粗体、斜体等行内格式）
      quillInstance.format(option.format, option.value, 'user');
      quillInstance.setSelection(newIndex, 0);
    }
  };

  useEffect(() => {
    if (!quillInstance) {
      return;
    }

    // 使用文本变化事件监听 '/' 字符的输入
    // 这样更可靠，不依赖于键盘绑定
    const textChangeHandler = (delta: any, oldDelta: any, source: string) => {
      // 只处理用户输入
      if (source !== 'user') {
        return;
      }

      // 检查是否有文本插入
      const ops = delta.ops || [];
      for (const op of ops) {
        if (typeof op.insert === 'string' && op.insert.includes('/')) {
          // 找到 '/' 字符的位置
          const text = op.insert;
          const slashIndex = text.indexOf('/');
          
          // 获取当前选择范围（插入后的光标位置）
          // 注意：text-change 事件触发时，文本已经插入，光标应该在插入文本的末尾
          // 使用 setTimeout 确保 DOM 已更新
          setTimeout(() => {
            if (!quillInstance) return;
            
            const currentRange = quillInstance.getSelection(true);
            if (!currentRange) {
              return;
            }

            // 计算 '/' 字符的实际位置
            // 插入文本后，光标在 currentRange.index（这个索引包括 BlockEmbed）
            // 如果插入的是单个字符 '/'，那么 '/' 的位置就是 currentRange.index - 1
            // 如果插入的是 "abc/def"，slashIndex 是 3，那么 '/' 的位置是 currentRange.index - (text.length - slashIndex - 1)
            // 简化：actualSlashIndex = currentRange.index - text.length + slashIndex
            let actualSlashIndex = currentRange.index - text.length + slashIndex;
            
            // 验证位置是否有效
            if (actualSlashIndex < 0) {
              // 如果计算出的位置无效，尝试从文档中查找最后一个 '/'
              const allText = quillInstance.getText();
              actualSlashIndex = allText.lastIndexOf('/');
            }

            // 验证找到的位置确实是 '/'
            if (actualSlashIndex >= 0) {
              const charAtPosition = quillInstance.getText(actualSlashIndex, 1);
              if (charAtPosition !== '/') {
                // 位置不对，从文档中查找最后一个 '/'
                const allText = quillInstance.getText();
                actualSlashIndex = allText.lastIndexOf('/');
              }
            }

            // 如果找到了 '/' 字符
            if (actualSlashIndex >= 0) {
              // 再次验证
              const charAtPosition = quillInstance.getText(actualSlashIndex, 1);
              if (charAtPosition === '/') {
                // 检查 '/' 是否在行首
                // 使用 Delta 来检查，这样可以正确处理 BlockEmbed
                const isAtLineStart = (() => {
                  if (actualSlashIndex === 0) {
                    return true; // 文档开始
                  }
                  
                  try {
                    // 方法1：简单检查文本（快速）
                    const textBeforeSlash = quillInstance.getText(actualSlashIndex - 1, 1);
                    if (textBeforeSlash === '\n') {
                      return true;
                    }
                    // 如果前面是空字符串，可能是 BlockEmbed，需要进一步检查
                    if (textBeforeSlash === '') {
                      // 继续使用 Delta 检查
                    } else {
                      // 前面有文本但不是换行符，不在行首
                      return false;
                    }
                    
                    // 方法2：如果文本检查失败，使用 Delta 检查（处理 BlockEmbed 情况）
                    // 获取完整的 Delta 内容
                    const contents = quillInstance.getContents();
                    const ops = contents.ops || [];
                    
                    // 计算文本索引对应的 Delta 位置
                    // 遍历 Delta 操作，找到包含 '/' 的操作
                    // 注意：需要直接查找包含 '/' 字符的操作，而不是通过文本索引计算
                    let foundOpIndex = -1;
                    let relativeIndex = -1;
                    
                    // 方法：直接查找包含 '/' 字符的操作
                    for (let i = 0; i < ops.length; i++) {
                      const op = ops[i];
                      const insert = op.insert;
                      
                      if (typeof insert === 'string' && insert.includes('/')) {
                        // 找到包含 '/' 的操作
                        foundOpIndex = i;
                        relativeIndex = insert.indexOf('/');
                        break;
                      }
                    }
                    
                    // 如果直接查找失败，使用文本索引方法（fallback）
                    if (foundOpIndex === -1) {
                      let textCount = 0; // 文本字符计数（不包括 BlockEmbed）
                      
                      for (let i = 0; i < ops.length; i++) {
                        const op = ops[i];
                        const insert = op.insert;
                        
                        if (typeof insert === 'string') {
                          // 文本操作
                          const textLength = insert.length;
                          
                          // 检查目标文本索引是否在当前操作中
                          if (textCount <= actualSlashIndex && actualSlashIndex < textCount + textLength) {
                            // 找到包含 '/' 的操作
                            foundOpIndex = i;
                            relativeIndex = actualSlashIndex - textCount;
                            break;
                          }
                          
                          textCount += textLength;
                        } else if (insert && typeof insert === 'object') {
                          // BlockEmbed 操作（不占用文本位置，跳过）
                          // textCount 不变
                        }
                      }
                    }
                    
                    // 如果找到了包含 '/' 的操作
                    if (foundOpIndex >= 0) {
                      const op = ops[foundOpIndex];
                      const insert = op.insert;
                      
                      if (typeof insert === 'string') {
                        // 如果 '/' 是字符串的第一个字符
                        if (relativeIndex === 0) {
                          // 检查前一个操作
                          if (foundOpIndex > 0) {
                            // 向前查找，跳过可能的其他文本操作，找到 BlockEmbed 或换行符
                            for (let j = foundOpIndex - 1; j >= 0; j--) {
                              const prevOp = ops[j];
                              const prevInsert = prevOp.insert;
                              
                              if (typeof prevInsert === 'string') {
                                // 如果前一个操作是字符串，检查是否以换行符结尾
                                if (prevInsert.endsWith('\n')) {
                                  return true;
                                }
                                // 如果前一个操作不是换行符，继续向前查找
                                // 可能是用户刚输入的其他字符，需要继续查找
                                continue;
                              } else if (prevInsert && typeof prevInsert === 'object') {
                                // 前一个操作是 BlockEmbed（chart 或 multiColumn）
                                // BlockEmbed 后面通常跟着换行符，所以是在行首
                                return true;
                              }
                            }
                            // 如果向前查找完所有操作都没找到 BlockEmbed 或换行符，不在行首
                            return false;
                          }
                          // 如果到达第一个操作，在行首
                          return foundOpIndex === 0;
                        } else {
                          // '/' 不是第一个字符，检查前面的字符是否是换行符
                          return insert[relativeIndex - 1] === '\n';
                        }
                      }
                    }
                    
                    // 如果没找到匹配的操作，返回 false
                    return false;
                  } catch (e) {
                    // 如果出错，使用简单的文本检查方法
                    const textBeforeSlash = actualSlashIndex > 0 
                      ? quillInstance.getText(actualSlashIndex - 1, 1) 
                      : '';
                    return textBeforeSlash === '\n';
                  }
                })();

                // 如果 '/' 在行首，显示 tooltip
                if (isAtLineStart) {
                  slashIndexRef.current = actualSlashIndex;

                  // 获取光标位置用于显示 tooltip
                  const bounds = quillInstance.getBounds(actualSlashIndex + 1);
                  if (bounds) {
                    // 设置tooltip位置
                    setTooltipPosition({
                      x: bounds.left,
                      y: bounds.top + bounds.height,
                    });
                    setShowTooltip(true);
                  }
                }
              }
            }
          }, 0);
          break;
        }
      }
    };

    // 处理用户继续输入其他字符的情况
    // 如果 tooltip 显示时用户输入了其他字符（非选项选择），应该删除 '/' 并隐藏 tooltip
    const textChangeHandlerForSlash = (delta: any, oldDelta: any, source: string) => {
      // 如果 tooltip 显示且有记录的 '/' 位置，且是用户输入
      if (source === 'user' && slashIndexRef.current >= 0 && quillInstance) {
        // 检查是否有删除操作（可能是我们自己的删除操作）
        const ops = delta.ops || [];
        let hasDelete = false;
        for (const op of ops) {
          if (op.delete) {
            hasDelete = true;
            // 如果是删除操作，可能是我们正在删除 '/'，不应该处理
            // 重置状态，让删除操作完成
            if (op.delete === 1) {
              slashIndexRef.current = -1;
              setShowTooltip(false);
              return;
            }
          }
        }

        // 如果没有删除操作，检查是否有文本插入
        if (!hasDelete) {
          for (const op of ops) {
            if (typeof op.insert === 'string') {
              const text = op.insert;
              // 如果插入了文本（包括空格），说明用户继续输入了
              // 此时应该删除 '/' 并隐藏 tooltip
              // 但排除换行符（Enter 键的情况）
              if (text.length > 0 && text !== '\n') {
                // 延迟删除，避免与用户的选择操作冲突
                setTimeout(() => {
                  if (slashIndexRef.current >= 0 && quillInstance) {
                    // 验证 '/' 字符是否还存在
                    const currentText = quillInstance.getText(slashIndexRef.current, 1);
                    if (currentText === '/') {
                      // 删除 '/' 字符
                      quillInstance.deleteText(slashIndexRef.current, 1);
                    }
                    slashIndexRef.current = -1;
                    setShowTooltip(false);
                  }
                }, 0);
                break;
              }
            }
          }
        }
      }
    };

    // 监听文本变化，同时处理 '/' 字符输入和用户继续输入的情况
    const combinedTextChangeHandler = (delta: any, oldDelta: any, source: string) => {
      textChangeHandler(delta, oldDelta, source);
      textChangeHandlerForSlash(delta, oldDelta, source);
    };
    quillInstance.on('text-change', combinedTextChangeHandler);

    // 点击编辑器其他区域时隐藏tooltip并删除 '/' 字符
    const clickHandler = (event: MouseEvent) => {
      // 如果点击的不是 tooltip，隐藏 tooltip 并删除 '/' 字符
      if (tooltipRef.current && !tooltipRef.current.contains(event.target as Node)) {
        if (slashIndexRef.current >= 0 && quillInstance) {
          // 删除 '/' 字符
          quillInstance.deleteText(slashIndexRef.current, 1);
          slashIndexRef.current = -1;
        }
        setShowTooltip(false);
      }
    };
    quillInstance.root.addEventListener('click', clickHandler);

    // 点击编辑器外部时隐藏tooltip并删除 '/' 字符
    const handleClickOutside = (event: MouseEvent) => {
      // 检查是否点击在编辑器外部
      const editorContainer = quillInstance.container;
      if (editorContainer && !editorContainer.contains(event.target as Node)) {
        if (tooltipRef.current && !tooltipRef.current.contains(event.target as Node)) {
          if (slashIndexRef.current >= 0 && quillInstance) {
            // 删除 '/' 字符
            quillInstance.deleteText(slashIndexRef.current, 1);
            slashIndexRef.current = -1;
          }
          setShowTooltip(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    // 添加 ESC 键处理，取消 tooltip 并删除 '/' 字符
    quillInstance.keyboard.addBinding(
      { key: 'Escape', shortKey: false },
      (range: any, context: any) => {
        // 检查 tooltip 是否显示（通过检查 slashIndexRef）
        if (slashIndexRef.current >= 0 && quillInstance) {
          // 删除 '/' 字符
          quillInstance.deleteText(slashIndexRef.current, 1);
          slashIndexRef.current = -1;
          setShowTooltip(false);
          return false; // 阻止默认行为
        }
        return true;
      }
    );

    // 清理函数
    return () => {
      // 清理事件监听器
      document.removeEventListener('mousedown', handleClickOutside);
      if (quillInstance && quillInstance.root) {
        quillInstance.root.removeEventListener('click', clickHandler);
      }

      // 移除事件监听器
      if (quillInstance) {
        quillInstance.off('text-change', combinedTextChangeHandler);
      }
    };
  }, [quillInstance]);

  return (
    <>
      {showTooltip && (
        <div
          ref={tooltipRef}
          style={{
            position: 'absolute',
            left: `${tooltipPosition.x}px`,
            top: `${tooltipPosition.y}px`,
            backgroundColor: 'white',
            border: '1px solid #ccc',
            borderRadius: '4px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
            padding: '8px',
            display: 'flex',
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: '4px',
            minWidth: '120px',
            zIndex: 1000,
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
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f0f0f0')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

