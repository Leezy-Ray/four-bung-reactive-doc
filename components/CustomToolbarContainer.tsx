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
  const [isEditMode, setIsEditMode] = useState(true);

  // 获取 toolbar 容器
  const getToolbarContainer = () => {
    if (!quillInstance?.getModule) {
      console.warn('CustomToolbarContainer: quillInstance.getModule is not available');
      return null;
    }
    const toolbarModule = quillInstance.getModule('toolbar') as { container?: HTMLElement } | null;
    if (!toolbarModule) {
      console.warn('CustomToolbarContainer: toolbar module not found');
      return null;
    }
    if (!toolbarModule.container) {
      console.warn('CustomToolbarContainer: toolbar container not found');
      return null;
    }
    
    // 确保只使用第一个工具栏容器
    const container = toolbarModule.container;
    const containerParent = container.parentElement;
    if (containerParent) {
      // 检查是否有多个工具栏
      const allToolbars = containerParent.querySelectorAll('.ql-toolbar');
      if (allToolbars.length > 1) {
        console.warn(`CustomToolbarContainer: Found ${allToolbars.length} toolbars, using the first one`);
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

  // 在 useEffect 中处理按钮创建和渲染
  useEffect(() => {
    if (!quillInstance) {
      return;
    }

    // 延迟执行，确保 Quill 完全初始化
    const timeoutId = setTimeout(() => {
      const toolbar = getToolbarContainer();
      if (!toolbar) {
        console.warn('CustomToolbarContainer: Toolbar container not found');
        return;
      }

    // 初始化编辑模式状态
    setIsEditMode(quillInstance.isEnabled());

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
          isEditMode,
          onModeChange: (newMode: boolean) => {
            setIsEditMode(newMode);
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
        formatsStyle: { marginLeft: 'auto' },
      },
    ];

    // 为每个按钮创建容器并渲染
    buttonConfigs.forEach((buttonConfig) => {
      const itemId = buttonConfig.id;

      // 检查容器是否已存在
      let container = containerRefs.current.get(itemId);
      if (!container) {
        // 创建格式组
        const group = document.createElement('span');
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
        containerRefs.current.set(itemId, container);
      }

      // 创建或获取 React Root
      let root = rootRefs.current.get(itemId);
      if (!root) {
        root = createRoot(container);
        rootRefs.current.set(itemId, root);
      }

      // 渲染组件
      root.render(
        React.createElement(buttonConfig.component as React.ComponentType<any>, {
          quillInstance,
          ...buttonConfig.props,
        })
      );
    });
    }, 0);

    
  }, [quillInstance, isEditMode]);


  return null;
}

export default CustomToolbarContainer;

