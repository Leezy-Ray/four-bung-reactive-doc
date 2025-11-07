// Quill 自定义 Blot 用于渲染图表组件
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import ChartDataComponent from '@/components/ChartData';
import type { ChartEmbed } from '@/types/content';

// 延迟获取 Quill，因为它在运行时才可用
let QuillInstance: any;
let BlockEmbedClass: any;

function getQuill() {
  if (!QuillInstance && typeof window !== 'undefined') {
    try {
      QuillInstance = require('quill').default;
    } catch (e) {
      console.error('Failed to load Quill:', e);
    }
  }
  return QuillInstance;
}

// 获取 BlockEmbed 类
function getBlockEmbed() {
  if (!BlockEmbedClass) {
    const Quill = getQuill();
    if (Quill) {
      BlockEmbedClass = Quill.import('blots/block/embed');
    }
  }
  return BlockEmbedClass;
}

// 创建 ChartBlot 类
function createChartBlotClass() {
  const BlockEmbed = getBlockEmbed();
  if (!BlockEmbed) {
    throw new Error('BlockEmbed not available. Make sure Quill is loaded before creating ChartBlot.');
  }

  class ChartBlot extends BlockEmbed {
    static blotName = 'chart';
    static tagName = 'div';
    static className = 'ql-chart';
    
    static create(value: ChartEmbed['chart']) {
      // BlockEmbed 的 create 方法需要创建实际的 DOM 节点
      // 确保 value 是有效的
      if (!value || typeof value !== 'object') {
        console.warn('ChartBlot.create: Invalid value', value);
        value = { type: 'chart-data', metricId: 0 } as ChartEmbed['chart'];
      }
      
      const node = document.createElement(this.tagName);
      
      // 确保节点已创建
      if (!node || !(node instanceof HTMLElement)) {
        console.error('ChartBlot.create: Failed to create node');
        return document.createElement('div');
      }
      
      node.setAttribute('data-chart-type', value?.type || 'chart-data');
      node.setAttribute('data-chart-metric-id', value?.metricId?.toString() || '0');
      node.setAttribute('data-chart-start-year', value?.startYear || '2021');
      node.setAttribute('data-chart-end-year', value?.endYear || '2025');
      node.setAttribute('data-chart-y-axis-min', value?.yAxisMin?.toString() || '');
      node.setAttribute('data-chart-y-axis-max', value?.yAxisMax?.toString() || '');
      node.setAttribute('data-chart-width', value?.width || '100%');
      node.setAttribute('data-chart-height', value?.height || '600px');
      node.classList.add(this.className);
      node.classList.add('ql-chart-wrapper');
      node.style.minHeight = '200px';
      node.style.border = '1px solid #e0e0e0';
      node.style.borderRadius = '4px';
      node.style.padding = '8px';
      node.style.margin = '8px 0';
      node.style.backgroundColor = '#f9f9f9';
      
      return node;
    }

    static value(node: HTMLElement): ChartEmbed['chart'] {
      return {
        type: (node.getAttribute('data-chart-type') || 'chart-data') as 'chart-data',
        metricId: parseInt(node.getAttribute('data-chart-metric-id') || '0'),
        startYear: node.getAttribute('data-chart-start-year') || '2021',
        endYear: node.getAttribute('data-chart-end-year') || '2025',
        yAxisMin: node.getAttribute('data-chart-y-axis-min') ? parseFloat(node.getAttribute('data-chart-y-axis-min')!) : undefined,
        yAxisMax: node.getAttribute('data-chart-y-axis-max') ? parseFloat(node.getAttribute('data-chart-y-axis-max')!) : undefined,
        width: node.getAttribute('data-chart-width') || '100%',
        height: node.getAttribute('data-chart-height') || '600px',
      };
    }

    private reactRoot: Root | null = null;
    private chartValue: ChartEmbed['chart'] | null = null;

    constructor(scroll: any, domNode: HTMLElement) {
      // Quill 的 BlockEmbed 标准构造函数签名: constructor(scroll, domNode)
      // 添加调试日志用于排查问题
      if (!domNode) {
        console.error('ChartBlot constructor: domNode is null or undefined', { scroll });
        throw new Error('ChartBlot requires a valid domNode');
      }
      const nodeInfo = {
        domNode,
        domNodeType: typeof domNode,
        nodeType: (domNode as any)?.nodeType,
        isHTMLElement: domNode instanceof HTMLElement
      };
      if (!(domNode instanceof HTMLElement)) {
        console.error('ChartBlot constructor: domNode is not an HTMLElement', nodeInfo);
        throw new Error('ChartBlot requires an HTMLElement as domNode');
      }
      
      // 直接传递参数给父类
      super(scroll, domNode);
    }

    attach() {
      super.attach();
      this.renderChart();
    }

    renderChart() {
      // 获取 domNode（从父类继承）
      const domNode = this.domNode as HTMLElement;
      if (!domNode || !(domNode instanceof HTMLElement)) {
        console.warn('ChartBlot: domNode is not a valid HTMLElement in renderChart', domNode);
        return;
      }
      
      const ChartBlotClass = this.constructor as any;
      const value = ChartBlotClass.value(domNode);
      this.chartValue = value;
      
      if (value && value.type === 'chart-data') {
        // 清理旧的 React root
        if (this.reactRoot) {
          this.reactRoot.unmount();
        }
        
        // 创建新的 React root 并渲染组件
        this.reactRoot = createRoot(domNode);
        
        // 获取 Quill 实例（用于更新内容）
        const QuillInstance = getQuill();
        const editorElement = domNode.closest('.ql-editor')?.parentElement;
        const quill = editorElement && QuillInstance ? QuillInstance.find(editorElement) : null;
        
        this.reactRoot.render(
          React.createElement(ChartDataComponent, {
            metricId: value.metricId,
            startYear: value.startYear,
            endYear: value.endYear,
            yAxisMin: value.yAxisMin,
            yAxisMax: value.yAxisMax,
            width: value.width,
            height: value.height,
            editable: true,
            onConfigChange: (config) => {
              // 更新 Blot 的值
              const updatedValue: ChartEmbed['chart'] = {
                type: 'chart-data',
                metricId: config.metricId,
                startYear: config.startYear,
                endYear: config.endYear,
                yAxisMin: config.yAxisMin,
                yAxisMax: config.yAxisMax,
                width: config.width,
                height: config.height,
              };
              
              // 更新 DOM 属性
              domNode.setAttribute('data-chart-metric-id', updatedValue.metricId.toString());
              domNode.setAttribute('data-chart-start-year', updatedValue.startYear || '2021');
              domNode.setAttribute('data-chart-end-year', updatedValue.endYear || '2025');
              domNode.setAttribute('data-chart-y-axis-min', updatedValue.yAxisMin?.toString() || '');
              domNode.setAttribute('data-chart-y-axis-max', updatedValue.yAxisMax?.toString() || '');
              domNode.setAttribute('data-chart-width', updatedValue.width || '100%');
              domNode.setAttribute('data-chart-height', updatedValue.height || '600px');
              
              // 重新渲染图表
              this.renderChart();
              
              // 通知 Quill 内容已更改
              if (quill && typeof (quill as any).update === 'function') {
                (quill as any).update('user');
              }
            }
          })
        );
      }
    }

    detach() {
      // 清理 React root
      if (this.reactRoot) {
        this.reactRoot.unmount();
        this.reactRoot = null;
      }
      super.detach();
    }
  }

  return ChartBlot;
}

// 延迟创建 ChartBlot 类
let ChartBlot: ReturnType<typeof createChartBlotClass> | null = null;

function getChartBlot() {
  if (!ChartBlot) {
    ChartBlot = createChartBlotClass();
  }
  return ChartBlot;
}

// 注册函数，需要在导入 Quill 后调用
export function registerChartBlot() {
  if (typeof window !== 'undefined') {
    const QuillInstance = getQuill();
    if (!QuillInstance) {
      console.error('Quill is not available. Cannot register ChartBlot.');
      return;
    }
    try {
      const ChartBlotClass = getChartBlot();
      QuillInstance.register(ChartBlotClass, true);
    } catch (e) {
      // 如果已经注册过，忽略错误
      console.log('ChartBlot already registered or registration failed:', e);
    }
  }
}

// 导出 getChartBlot 以便在其他地方使用
export { getChartBlot };

// 默认导出（延迟创建）
export default getChartBlot;
