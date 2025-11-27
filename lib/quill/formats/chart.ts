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

    // 使用capture阶段捕获事件，确保在其他处理之前处理
    domNode.addEventListener('click', handleClick, true);
    
    // 保存事件处理器引用，以便在detach时清理
    (domNode as any).__chartBlotClickHandler = handleClick;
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
