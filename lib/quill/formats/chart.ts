// Quill 自定义 Blot 用于渲染图表组件
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import Quill from 'quill';
import ChartDataComponent from '@/components/ChartData';
import {  getGlobalQuillInstance } from '@/lib/quill/utils/quill-instance';

// 获取 BlockEmbed 类
const BlockEmbed = Quill.import('blots/block/embed') as any;

// 图表 Blot 的值类型（包含高度参数）
export type ChartBlotValue = {
  metricId: number;
  startYear?: string;
  endYear?: string;
  yAxisMin?: number;
  yAxisMax?: number;
  height?: string; // 图表高度
};

// 直接声明 ChartBlot 类
export class ChartBlot extends BlockEmbed {
  static blotName = 'chart';
  static tagName = 'div';
  static className = 'ql-chart';
  
  // 静态标志，用于跟踪是否已经注册过
  private static isRegistered = false;
  
  private reactRoot: Root | null = null;

  static create(value: ChartBlotValue) {
    // 确保 value 是有效的
    if (!value || typeof value !== 'object') {
      console.warn('ChartBlot.create: Invalid value', value);
      value = { metricId: 0, startYear: '2021', endYear: '2025' };
    }
    
    const node = document.createElement(this.tagName);
    
    // 确保节点已创建
    if (!node || !(node instanceof HTMLElement)) {
      console.error('ChartBlot.create: Failed to create node');
      return document.createElement('div');
    }
    
    const chartHeight = value.height || '400px';
    node.setAttribute('data-chart-metric-id', value.metricId?.toString() || '0');
    node.setAttribute('data-chart-start-year', value.startYear || '2021');
    node.setAttribute('data-chart-end-year', value.endYear || '2025');
    node.setAttribute('data-chart-y-axis-min', value.yAxisMin?.toString() || '');
    node.setAttribute('data-chart-y-axis-max', value.yAxisMax?.toString() || '');
    node.setAttribute('data-chart-height', chartHeight);
    node.classList.add(this.className);
    node.classList.add('ql-chart-wrapper');
    
    // 设置样式，使其占据文档流空间
    node.style.position = 'relative';
    node.style.width = '100%';
    node.style.height = chartHeight; // 使用配置的高度
    node.style.minHeight = chartHeight; // 保留 min-height 作为最小高度
    node.style.margin = '0';
    node.style.padding = '0';
    node.style.overflow = 'visible';
    node.style.display = 'flex'; // 使用 flex 布局
    node.style.flexDirection = 'column'; // 垂直方向
    
    return node;
  }

  static value(node: HTMLElement): ChartBlotValue {
    return {
      metricId: parseInt(node.getAttribute('data-chart-metric-id') || '0'),
      startYear: node.getAttribute('data-chart-start-year') || '2021',
      endYear: node.getAttribute('data-chart-end-year') || '2025',
      yAxisMin: node.getAttribute('data-chart-y-axis-min') ? parseFloat(node.getAttribute('data-chart-y-axis-min')!) : undefined,
      yAxisMax: node.getAttribute('data-chart-y-axis-max') ? parseFloat(node.getAttribute('data-chart-y-axis-max')!) : undefined,
      height: node.getAttribute('data-chart-height') || '400px',
    };
  }

  constructor(scroll: any, domNode: HTMLElement) {
    // Quill 的 BlockEmbed 标准构造函数签名: constructor(scroll, domNode)
    if (!domNode || !(domNode instanceof HTMLElement)) {
      console.error('ChartBlot constructor: domNode is not a valid HTMLElement', { domNode });
      throw new Error('ChartBlot requires a valid HTMLElement as domNode');
    }
    
    super(scroll, domNode);
  }

  attach() {
    super.attach();
    this.renderChart();
    this.setupClickHandler();
  }

  setupClickHandler() {
    const domNode = this.domNode as HTMLElement;
    if (!domNode || !(domNode instanceof HTMLElement)) {
      return;
    }

    // 添加点击事件监听器，阻止光标出现在blot所在的行
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      
      // 检查点击目标是否是交互元素（按钮、输入框、选择框等）
      const isInteractiveElement = target.closest('button, input, select, textarea, a[href]') !== null;
      
      // 如果是交互元素，不阻止事件，让它们正常工作
      if (isInteractiveElement) {
        return;
      }
      
      // 检查是否点击在编辑输入框的容器内（包括输入框本身和对话框）
      const isEditDialog = target.closest('.absolute.z-50') !== null || 
                          target.closest('[class*="border-blue-500"]') !== null;
      if (isEditDialog) {
        return;
      }
      
      // 检查是否点击在 ECharts 图表区域内
      // ECharts 使用 canvas 元素渲染图表，也可能使用 SVG
      const isEChartsElement = 
        target.tagName === 'CANVAS' || 
        target.tagName === 'SVG' ||
        target.closest('canvas') !== null ||
        target.closest('svg') !== null ||
        // 检查是否在包含 ECharts 实例的容器内
        target.closest('[data-echarts-instance]') !== null;
      
      // 如果点击在 ECharts 元素上，不阻止事件，让 ECharts 处理点击事件
      if (isEChartsElement) {
        return;
      }
      
      // 检查是否点击在图表容器内的其他可交互区域
      // 查找包含 ReactECharts 的容器（通过查找包含 canvas 的 div）
      const chartContainer = domNode.querySelector('div[style*="position"]') || 
                            domNode.querySelector('canvas')?.parentElement;
      if (chartContainer && chartContainer.contains(target) && chartContainer.querySelector('canvas')) {
        // 如果点击在图表容器内（且容器包含 canvas），不阻止事件
        return;
      }
      
      // 获取Quill实例
      const quill = getGlobalQuillInstance() 
      if (!quill) {
        return;
      }

      // 获取点击位置相对于blot的位置
      const rect = domNode.getBoundingClientRect();
      const clickY = e.clientY;
      
      // 检查是否点击在调整大小的手柄区域（底部8px区域）
      // ChartDataComponent 可能有调整大小手柄，检查底部区域
      const resizeHandleHeight = 8;
      const isResizeHandle = clickY >= rect.bottom - resizeHandleHeight;
      
      // 如果点击的是调整大小的手柄，不处理（让调整大小功能正常工作）
      if (isResizeHandle) {
        return;
      }

      // 阻止默认行为，防止光标出现在blot所在的行
      e.preventDefault();
      e.stopPropagation();

      // 找到这个blot在文档中的位置
      const blot = (quill as any).scroll.find(domNode, true);
      if (!blot) {
        return;
      }

      // 获取blot的索引位置
      const blotIndex = blot.offset((quill as any).scroll);

      // 计算blot的中心位置
      const blotCenterY = rect.top + rect.height / 2;

      // 如果点击在上半部分，将光标放在上一行；否则放在下一行
      let targetIndex: number;
      if (clickY < blotCenterY) {
        // 点击在上半部分，光标放在上一行（blot之前）
        targetIndex = blotIndex;
      } else {
        // 点击在下半部分，光标放在下一行（blot之后）
        // BlockEmbed占据一个位置，所以下一行是blotIndex + 1
        targetIndex = blotIndex + 1;
      }

      // 确保索引有效
      const docLength = quill.getLength();
      if (targetIndex < 0) {
        targetIndex = 0;
      } else if (targetIndex > docLength) {
        targetIndex = docLength;
      }

      // 设置光标位置
      // 使用setTimeout确保在事件处理完成后设置光标
      setTimeout(() => {
        try {
          quill.setSelection(targetIndex, 0, 'user');
        } catch (error) {
          console.warn('ChartBlot: Failed to set selection', error);
        }
      }, 0);
    };

    // 处理键盘事件，防止 Quill 处理输入框的键盘事件
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      
      // 检查是否在输入框、文本区域或其他交互元素中
      const isInteractiveElement = target.tagName === 'INPUT' || 
                                   target.tagName === 'TEXTAREA' ||
                                   target.isContentEditable ||
                                   target.closest('input, textarea, [contenteditable="true"]') !== null;
      
      // 检查是否在编辑对话框中
      const isInEditDialog = target.closest('.absolute.z-50') !== null ||
                            target.closest('[class*="border-blue-500"]') !== null;
      
      // 如果是在交互元素中或编辑对话框中，阻止 Quill 处理键盘事件
      if (isInteractiveElement || isInEditDialog) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        // 对于输入框，完全阻止 Quill 处理
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
          e.preventDefault();
        }
      }
    };

    // 使用capture阶段捕获事件，确保在其他处理之前处理
    domNode.addEventListener('click', handleClick, true);
    domNode.addEventListener('keydown', handleKeyDown, true);
    domNode.addEventListener('keyup', handleKeyDown, true);
    
    // 保存事件处理器引用，以便在detach时清理
    (domNode as any).__chartBlotClickHandler = handleClick;
    (domNode as any).__chartBlotKeyHandler = handleKeyDown;
  }

  renderChart() {
    const domNode = this.domNode as HTMLElement;
    if (!domNode || !(domNode instanceof HTMLElement)) {
      console.warn('ChartBlot: domNode is not a valid HTMLElement in renderChart', domNode);
      return;
    }
    
    // 先读取当前 DOM 中的高度（可能已经被 onHeightUpdate 更新）
    const value = (this.constructor as typeof ChartBlot).value(domNode);
    
    // 确保容器有明确的高度
    const chartHeight = value.height || '400px';
    
    if (!domNode.style.height || domNode.style.height === 'auto' || domNode.style.height === '0px') {
      domNode.style.height = chartHeight;
    }
    if (!domNode.style.minHeight || domNode.style.minHeight === 'auto' || domNode.style.minHeight === '0px') {
      domNode.style.minHeight = chartHeight;
    }
    
    // 获取 Quill 实例（用于检查是否可编辑）
    const quill = getGlobalQuillInstance()
    const editable = quill ? (quill.root as HTMLElement).contentEditable !== 'false' : false;
    
    // 创建 React 元素 - 直接使用 ChartData 组件
    const chartElement = React.createElement(ChartDataComponent, {
      metricId: value.metricId,
      startYear: value.startYear,
      endYear: value.endYear,
      yAxisMin: value.yAxisMin,
      yAxisMax: value.yAxisMax,
      height: chartHeight,
      chartDomNode: domNode, // 传递 DOM 节点用于拖拽功能
      onHeightUpdate: (newHeight: string) => {
        // 更新 DOM 属性
        domNode.setAttribute('data-chart-height', newHeight);
        domNode.style.height = newHeight;
        domNode.style.minHeight = newHeight;
        
        // 重新渲染组件以更新 height prop
        // 延迟一下，确保 DOM 更新完成
        setTimeout(() => {
          this.renderChart();
        }, 50);
        
        // 通知 Quill 内容已更改
        if (quill && typeof (quill as any).update === 'function') {
          (quill as any).update('user');
        }
      },
      onConfigUpdate: (config) => {
        if (!quill) return;
        
        // 更新 DOM 属性
        if (config.metricId !== undefined) {
          domNode.setAttribute('data-chart-metric-id', config.metricId.toString());
        }
        if (config.startYear !== undefined) {
          domNode.setAttribute('data-chart-start-year', config.startYear);
        }
        if (config.endYear !== undefined) {
          domNode.setAttribute('data-chart-end-year', config.endYear);
        }
        if (config.yAxisMin !== undefined) {
          domNode.setAttribute('data-chart-y-axis-min', config.yAxisMin.toString());
        } else if (config.yAxisMin === null) {
          domNode.removeAttribute('data-chart-y-axis-min');
        }
        if (config.yAxisMax !== undefined) {
          domNode.setAttribute('data-chart-y-axis-max', config.yAxisMax.toString());
        } else if (config.yAxisMax === null) {
          domNode.removeAttribute('data-chart-y-axis-max');
        }
        
        // 找到这个 Blot 在文档中的位置
        const blot = (quill as any).scroll.find(domNode, true);
        if (blot) {
          const blotIndex = blot.offset((quill as any).scroll);
          
          // 在更新 DOM 属性之前，先获取当前 Blot 的值
          // 这样我们可以合并新旧值
          const currentValue = (this.constructor as typeof ChartBlot).value(domNode);
          
          // 构建新的值（合并当前值和新的配置）
          const newValue: ChartBlotValue = {
            ...currentValue,
            ...(config.metricId !== undefined && { metricId: config.metricId }),
            ...(config.startYear !== undefined && { startYear: config.startYear }),
            ...(config.endYear !== undefined && { endYear: config.endYear }),
            ...(config.yAxisMin !== undefined && { yAxisMin: config.yAxisMin }),
            ...(config.yAxisMax !== undefined && { yAxisMax: config.yAxisMax }),
          };
          
          // 保存当前光标位置
          const currentSelection = quill.getSelection();
          
          // 使用 Quill 的 format API 更新 Blot 的值
          // 这会触发 Quill 的内容变更事件
          try {
            // 先删除旧的 Blot（使用 'silent' 模式避免触发事件）
            quill.deleteText(blotIndex, 1, 'silent');
            // 插入新的 Blot（使用新值，这会触发 'user' 事件）
            // insertEmbed 会调用 ChartBlot.create(newValue)，这会创建带有正确属性的新 DOM 节点
            quill.insertEmbed(blotIndex, 'chart', newValue, 'user');
            
            // 确保 Quill 的内容变更被正确检测
            // 使用 setTimeout 确保 DOM 更新完成后再触发事件
            setTimeout(() => {
              // 手动触发一次内容变更检测，确保 WebSocket 同步
              const currentDelta = quill.getContents();
              if (typeof (quill as any).emitter !== 'undefined' && (quill as any).emitter) {
                // 触发 text-change 事件，确保内容变更被检测到
                (quill as any).emitter.emit('text-change', currentDelta, currentDelta, 'user');
              }
            }, 10);
            
            // 恢复光标位置（如果之前有光标）
            if (currentSelection) {
              // 如果光标在 Blot 之后，保持位置；如果在 Blot 之前，也保持位置
              const newIndex = currentSelection.index <= blotIndex ? currentSelection.index : currentSelection.index;
              quill.setSelection(newIndex, 0, 'silent');
            }
          } catch (error) {
            console.warn('ChartBlot: Failed to update via format API, using fallback', error);
            // 如果 format API 失败，使用 fallback：直接更新 DOM 并触发事件
            // 重新渲染组件以应用新配置
            setTimeout(() => {
              this.renderChart();
            }, 50);
            
            // 手动触发 Quill 的内容变更事件
            if (typeof (quill as any).update === 'function') {
              (quill as any).update('user');
            }
            // 触发 text-change 事件（使用 Quill 的内部事件系统）
            const oldDelta = quill.getContents();
            const newDelta = quill.getContents();
            if (typeof (quill as any).emitter !== 'undefined' && (quill as any).emitter) {
              (quill as any).emitter.emit('text-change', newDelta, oldDelta, 'user');
            }
          }
        } else {
          // 如果找不到 Blot，使用 fallback 方法
          setTimeout(() => {
            this.renderChart();
          }, 50);
          
          if (typeof (quill as any).update === 'function') {
            (quill as any).update('user');
          }
          // 触发 text-change 事件（使用 Quill 的内部事件系统）
          const oldDelta = quill.getContents();
          const newDelta = quill.getContents();
          if (typeof (quill as any).emitter !== 'undefined' && (quill as any).emitter) {
            (quill as any).emitter.emit('text-change', newDelta, oldDelta, 'user');
          }
        }
      },
      onDelete: () => {
        if (!quill) return;
        
        // 找到当前 Blot 在 Quill 中的索引
        const blot = (quill as any).scroll.find(domNode, true);
        if (blot) {
          const blotIndex = blot.offset((quill as any).scroll);
          if (blotIndex !== null && blotIndex !== undefined) {
            // 删除 Blot（删除 1 个字符，因为 Blot 占用 1 个字符位置）
            quill.deleteText(blotIndex, 1, 'user');
            
            // 如果删除后还有内容，将光标设置到删除位置
            const length = quill.getLength();
            if (length > 1) {
              const newIndex = Math.min(blotIndex, length - 1);
              quill.setSelection(newIndex, 0, 'user');
            }
          }
        }
      },
    });
    
    // 如果 root 已存在，直接更新；否则创建新的 root
    if (this.reactRoot) {
      // 使用现有的 root 更新组件
      this.reactRoot.render(chartElement);
    } else {
      // 直接创建 React root，让 React 组件自己处理容器尺寸检查
      // 因为 React 组件内部已经有完善的容器尺寸检查机制
      this.reactRoot = createRoot(domNode);
      this.reactRoot.render(chartElement);
    }
  }

  detach() {
    // 清理点击事件监听器
    const domNode = this.domNode as HTMLElement;
    if (domNode && (domNode as any).__chartBlotClickHandler) {
      const handler = (domNode as any).__chartBlotClickHandler;
      domNode.removeEventListener('click', handler, true);
      delete (domNode as any).__chartBlotClickHandler;
    }
    
    // 清理键盘事件监听器
    if (domNode && (domNode as any).__chartBlotKeyHandler) {
      const handler = (domNode as any).__chartBlotKeyHandler;
      domNode.removeEventListener('keydown', handler, true);
      domNode.removeEventListener('keyup', handler, true);
      delete (domNode as any).__chartBlotKeyHandler;
    }

    // 清理 React root
    if (this.reactRoot) {
      const rootToUnmount = this.reactRoot;
      this.reactRoot = null;
      // 延迟卸载，确保 React 有足够时间清理
      setTimeout(() => {
        try {
          rootToUnmount.unmount();
        } catch (error) {
          console.warn('ChartBlot: Error unmounting React root', error);
        }
      });
    }
    super.detach();
  }

  // 静态方法：注册 ChartBlot
  static register(QuillClass?: typeof Quill, quillInstance?: Quill) {
    // 检查是否已经注册过，避免重复注册导致无限递归
    if (ChartBlot.isRegistered) {
      return;
    }

    // 在调用 Quill.register 之前就设置标志，防止 Quill.register 内部调用 register 时导致递归
    ChartBlot.isRegistered = true;

    try {
      // 直接注册 Blot 类，Quill 会根据 static blotName 自动识别
      Quill.register(ChartBlot, true);
    } catch (e: any) {
      // 如果注册失败，重置标志
      ChartBlot.isRegistered = false;
      // 如果已经注册过，忽略错误并重新设置标志
      if (e?.message && (e.message.includes('already registered') || e.message.includes('Cannot overwrite'))) {
        ChartBlot.isRegistered = true;
        return;
      }
      console.log('ChartBlot registration failed:', e);
    }
  }
}
