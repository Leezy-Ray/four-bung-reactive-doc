// Quill 自定义 Blot 用于渲染图表组件
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import Quill from 'quill';
import ChartDataComponent from '@/components/ChartData';
import { getQuillInstanceFromNode } from '@/lib/quill/utils/quill-instance';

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
  }

  renderChart() {
    const domNode = this.domNode as HTMLElement;
    if (!domNode || !(domNode instanceof HTMLElement)) {
      console.warn('ChartBlot: domNode is not a valid HTMLElement in renderChart', domNode);
      return;
    }
    
    // 先读取当前 DOM 中的高度（可能已经被 onHeightUpdate 更新）
    const value = (this.constructor as typeof ChartBlot).value(domNode);
    
    // 获取 Quill 实例（用于检查是否可编辑）
    const quill = getQuillInstanceFromNode(domNode);
    const editable = quill ? (quill.root as HTMLElement).contentEditable !== 'false' : false;
    
    // 创建 React 元素 - 直接使用 ChartData 组件
    const chartElement = React.createElement(ChartDataComponent, {
      metricId: value.metricId,
      startYear: value.startYear,
      endYear: value.endYear,
      yAxisMin: value.yAxisMin,
      yAxisMax: value.yAxisMax,
      height: value.height || '400px',
      editable,
      onHeightUpdate: (newHeight: string) => {
        // 更新 DOM 属性
        domNode.setAttribute('data-chart-height', newHeight);
        domNode.style.height = newHeight;
        domNode.style.minHeight = newHeight;
        
        // 重新渲染组件以更新 height prop
        this.renderChart();
        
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
      // 创建新的 React root 并渲染组件
      this.reactRoot = createRoot(domNode);
      this.reactRoot.render(chartElement);
    }
  }

  detach() {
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
