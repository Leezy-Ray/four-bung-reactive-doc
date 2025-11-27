'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import EditViewToggleButton from './EditViewToggleButton';
import ChartToolbarButton from './ChartToolbarButton';
import MultiColumnToolbarButton from './MultiColumnToolbarButton';
import FileToolbarButton from './FileToolbarButton';

/**
 * 自定义工具栏项的 Props 接口
 */
export interface CustomToolbarItemProps {
  quillInstance: any;
  [key: string]: any;
}

interface CustomToolbarContainerProps {
  quillInstance: any;
}

function CustomToolbarContainer({
  quillInstance,
}: CustomToolbarContainerProps) {
  const containerRefs = useRef<Map<string, HTMLElement>>(new Map());
  const rootRefs = useRef<Map<string, Root>>(new Map());
  const groupRefs = useRef<Map<string, HTMLElement>>(new Map());
  const [isEditMode, setIsEditMode] = useState(true);
  const isEditModeRef = useRef<boolean>(true);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef<number>(0);

  // 检查元素是否仍在 DOM 中
  const isElementInDOM = (element: HTMLElement): boolean => {
    if (!element) return false;
    try {
      return element.isConnected || document.body.contains(element);
    } catch {
      return false;
    }
  };

  // 清理单个按钮
  const cleanupButton = (itemId: string) => {
    // 卸载 React root
    const root = rootRefs.current.get(itemId);
    if (root) {
      try {
        root.unmount();
      } catch (e) {
        console.warn(`Failed to unmount root for ${itemId}:`, e);
      }
      rootRefs.current.delete(itemId);
    }

    // 移除 DOM 元素
    const group = groupRefs.current.get(itemId);
    if (group && isElementInDOM(group)) {
      try {
        group.remove();
      } catch (e) {
        console.warn(`Failed to remove group for ${itemId}:`, e);
      }
    }

    // 清理 refs
    containerRefs.current.delete(itemId);
    groupRefs.current.delete(itemId);
  };

  // 清理所有按钮
  const cleanupAllButtons = () => {
    const allItemIds = Array.from(containerRefs.current.keys());
    allItemIds.forEach(cleanupButton);
  };

  // 获取 toolbar 容器
  const getToolbarContainer = () => {
    if (!quillInstance?.getModule) {
      return null;
    }
    const toolbarModule = quillInstance.getModule('toolbar') as { container?: HTMLElement } | null;
    if (!toolbarModule?.container) {
      return null;
    }
    
    const container = toolbarModule.container;
    
    // 确保只使用第一个工具栏容器
    const containerParent = container.parentElement;
    if (containerParent) {
      const allToolbars = containerParent.querySelectorAll('.ql-toolbar');
      if (allToolbars.length > 1) {
        // 隐藏其他工具栏
        allToolbars.forEach((toolbar, index) => {
          if (index > 0) {
            (toolbar as HTMLElement).style.display = 'none';
          }
        });
      }
    }
    
    return container;
  };

  // 初始化按钮的函数
  const initButtons = (retryCount = 0) => {
    if (!quillInstance) {
      return;
    }

    const toolbar = getToolbarContainer();
    if (!toolbar) {
      // 如果工具栏还未准备好，重试最多 5 次
      if (retryCount < 5) {
        timeoutRef.current = setTimeout(() => {
          initButtons(retryCount + 1);
        }, 100 * (retryCount + 1)); // 递增延迟：100ms, 200ms, 300ms...
      } else {
        console.warn('CustomToolbarContainer: Toolbar container not found after retries');
      }
      return;
    }

    // 重置重试计数
    retryCountRef.current = 0;

    // 检查并清理无效的容器引用
    containerRefs.current.forEach((container, itemId) => {
      if (!isElementInDOM(container)) {
        cleanupButton(itemId);
      }
    });

    // 初始化编辑模式状态
    const currentEditMode = quillInstance.isEnabled();
    setIsEditMode(currentEditMode);
    isEditModeRef.current = currentEditMode;

    // 定义按钮配置
    const buttonConfigs = [
      {
        id: 'chart-toolbar-button',
        component: ChartToolbarButton,
        props: {
          onClick: () => {
            const event = new CustomEvent('quill-show-chart-dialog');
            quillInstance.root.dispatchEvent(event);
          },
        },
        formatsStyle: undefined,
      },
      {
        id: 'multi-column-toolbar-button',
        component: MultiColumnToolbarButton,
        props: {
          onClick: () => {
            const event = new CustomEvent('quill-show-multi-column-dialog');
            quillInstance.root.dispatchEvent(event);
          },
        },
        formatsStyle: undefined,
      },
      {
        id: 'file-toolbar-button',
        component: FileToolbarButton,
        props: {
          onClick: () => {
            const event = new CustomEvent('quill-show-file-upload-dialog');
            quillInstance.root.dispatchEvent(event);
          },
        },
        formatsStyle: undefined,
      },
      {
        id: 'edit-view-toggle',
        component: EditViewToggleButton,
        props: {
          isEditMode: isEditModeRef.current,
          onModeChange: (newMode: boolean) => {
            setIsEditMode(newMode);
            isEditModeRef.current = newMode;
            if (newMode) {
              quillInstance.enable(true);
            } else {
              quillInstance.disable();
            }
            const event = new CustomEvent('quill-editor-mode-change', {
              detail: { editable: newMode },
            });
            quillInstance.root.dispatchEvent(event);
          },
        },
        formatsStyle: undefined,
      },
    ];

    // 为每个按钮创建容器并渲染
    buttonConfigs.forEach((buttonConfig) => {
      const itemId = buttonConfig.id;

      // 检查容器是否已存在且有效
      let container = containerRefs.current.get(itemId);
      let group = groupRefs.current.get(itemId);

      // 如果容器不存在或不在 DOM 中，需要重新创建
      if (!container || !isElementInDOM(container)) {
        // 如果旧的容器存在但无效，先清理
        if (container || group) {
          cleanupButton(itemId);
        }

        // 创建格式组
        group = document.createElement('span');
        group.className = 'ql-formats';
        if (buttonConfig.formatsStyle) {
          Object.assign(group.style, buttonConfig.formatsStyle);
        }

        // 创建内部容器
        container = document.createElement('span');
        container.setAttribute('data-custom-toolbar-id', itemId);
        container.style.display = 'inline-flex';
        container.style.alignItems = 'center';
        container.style.justifyContent = 'center';
        container.style.height = '24px';
        container.style.lineHeight = '24px';
        container.style.verticalAlign = 'middle';

        group.appendChild(container);
        toolbar.appendChild(group);
        
        // 保存引用
        containerRefs.current.set(itemId, container);
        groupRefs.current.set(itemId, group);

        // 创建新的 React Root
        const root = createRoot(container);
        rootRefs.current.set(itemId, root);
      }

      // 获取 React Root（应该已经存在）
      const root = rootRefs.current.get(itemId);
      if (!root) {
        console.warn(`CustomToolbarContainer: Root not found for ${itemId}, creating new one`);
        const newRoot = createRoot(container);
        rootRefs.current.set(itemId, newRoot);
      }

      // 渲染组件
      const currentRoot = rootRefs.current.get(itemId);
      if (currentRoot && container) {
        try {
          currentRoot.render(
            React.createElement(buttonConfig.component as React.ComponentType<any>, {
              quillInstance,
              ...buttonConfig.props,
            })
          );
        } catch (e) {
          console.error(`Failed to render button ${itemId}:`, e);
          // 如果渲染失败，清理并尝试重新创建
          cleanupButton(itemId);
        }
      }
    });
  };

  // 在 useEffect 中处理按钮创建和渲染
  useEffect(() => {
    if (!quillInstance) {
      cleanupAllButtons();
      return;
    }

    let observer: MutationObserver | null = null;
    let checkInterval: ReturnType<typeof setInterval> | null = null;

    // 初始化按钮的函数（带防抖）
    const debouncedInitButtons = () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = setTimeout(() => {
        initButtons();
      }, 50);
    };

    // 初始初始化
    timeoutRef.current = setTimeout(() => {
      initButtons();
    }, 0);

    // 设置 MutationObserver 监听工具栏变化
    try {
      const toolbar = getToolbarContainer();
      if (toolbar) {
        // 检查按钮是否丢失的定期检查
        checkInterval = setInterval(() => {
          const currentToolbar = getToolbarContainer();
          if (!currentToolbar) return;

          // 检查所有按钮是否都在 DOM 中
          let needsReinit = false;
          containerRefs.current.forEach((container, itemId) => {
            if (!isElementInDOM(container)) {
              needsReinit = true;
            }
          });

          // 如果按钮丢失了，重新初始化
          if (needsReinit) {
            debouncedInitButtons();
          }
        }, 1000); // 每秒检查一次

        // 监听工具栏的 DOM 变化
        observer = new MutationObserver((mutations) => {
          let shouldReinit = false;

          mutations.forEach((mutation) => {
            // 如果工具栏的子节点被移除，可能需要重新添加按钮
            if (mutation.type === 'childList' && mutation.removedNodes.length > 0) {
              mutation.removedNodes.forEach((node) => {
                if (node.nodeType === Node.ELEMENT_NODE) {
                  const element = node as HTMLElement;
                  // 检查被移除的节点是否包含我们的按钮
                  const customButton = element.querySelector?.('[data-custom-toolbar-id]');
                  if (customButton || element.hasAttribute?.('data-custom-toolbar-id')) {
                    shouldReinit = true;
                  }
                }
              });
            }
          });

          if (shouldReinit) {
            debouncedInitButtons();
          }
        });

        observer.observe(toolbar, {
          childList: true,
          subtree: true,
        });
      }
    } catch (e) {
      console.warn('Failed to set up MutationObserver:', e);
    }

    // 清理函数
    return () => {
      // 清除定时器
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }

      // 清除检查间隔
      if (checkInterval) {
        clearInterval(checkInterval);
        checkInterval = null;
      }

      // 断开观察者
      if (observer) {
        observer.disconnect();
        observer = null;
      }

      // 清理所有按钮
      cleanupAllButtons();
    };
  }, [quillInstance]); // 只依赖 quillInstance，isEditMode 的变化通过重新渲染处理

  // 当 isEditMode 变化时，更新编辑切换按钮
  useEffect(() => {
    if (!quillInstance) return;

    // 更新 ref
    isEditModeRef.current = isEditMode;

    const editViewToggleId = 'edit-view-toggle';
    const root = rootRefs.current.get(editViewToggleId);
    const container = containerRefs.current.get(editViewToggleId);

    if (root && container && isElementInDOM(container)) {
      const toolbar = getToolbarContainer();
      if (toolbar) {
        try {
          root.render(
            React.createElement(EditViewToggleButton, {
              quillInstance,
              isEditMode: isEditModeRef.current,
              onModeChange: (newMode: boolean) => {
                setIsEditMode(newMode);
                isEditModeRef.current = newMode;
                if (newMode) {
                  quillInstance.enable(true);
                } else {
                  quillInstance.disable();
                }
                const event = new CustomEvent('quill-editor-mode-change', {
                  detail: { editable: newMode },
                });
                quillInstance.root.dispatchEvent(event);
              },
            })
          );
        } catch (e) {
          console.error('Failed to update edit view toggle button:', e);
        }
      }
    }
  }, [isEditMode, quillInstance]);

  return null;
}

export default CustomToolbarContainer;

