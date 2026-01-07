// Quill 自定义 Blot 用于渲染表格组件
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import Quill from 'quill';
import TableData from '@/components/TableData';
import { getGlobalQuillInstance } from '@/lib/quill/utils/quill-instance';

// 获取 BlockEmbed 类
const BlockEmbed = Quill.import('blots/block/embed') as any;

// 表格 Blot 的值类型
export type TableBlotValue = {
  metricIds: number[];
  startDate: string;
  endDate: string;
  decimalPlaces?: number;
  formulaColumns?: Array<{ name: string; formula: string }>;
  height?: string;
};

// 直接声明 TableBlot 类
export class TableBlot extends BlockEmbed {
  static blotName = 'table';
  static tagName = 'div';
  static className = 'ql-table';
  
  // 静态标志，用于跟踪是否已经注册过
  private static isRegistered = false;
  
  private reactRoot: Root | null = null;

  static create(value: TableBlotValue) {
    // 确保 value 是有效的
    if (!value || typeof value !== 'object') {
      console.warn('TableBlot.create: Invalid value', value);
      const today = new Date();
      const endDate = today.toISOString().split('T')[0];
      const weekAgo = new Date(today);
      weekAgo.setDate(today.getDate() - 7);
      const startDate = weekAgo.toISOString().split('T')[0];
      value = { metricIds: [], startDate, endDate };
    }
    
    const node = document.createElement(this.tagName);
    
    // 确保节点已创建
    if (!node || !(node instanceof HTMLElement)) {
      console.error('TableBlot.create: Failed to create node');
      return document.createElement('div');
    }
    
    const tableHeight = value.height || '400px';
    node.setAttribute('data-table-metric-ids', JSON.stringify(value.metricIds || []));
    node.setAttribute('data-table-start-date', value.startDate || '');
    node.setAttribute('data-table-end-date', value.endDate || '');
    node.setAttribute('data-table-decimal-places', String(value.decimalPlaces ?? 2));
    node.setAttribute('data-table-formula-columns', JSON.stringify(value.formulaColumns || []));
    node.setAttribute('data-table-height', tableHeight);
    node.classList.add(this.className);
    node.classList.add('ql-table-wrapper');
    
    // 设置样式
    node.style.position = 'relative';
    node.style.width = '100%';
    node.style.height = tableHeight;
    node.style.minHeight = tableHeight;
    node.style.margin = '0';
    node.style.padding = '0';
    node.style.overflow = 'visible';
    node.style.display = 'flex';
    node.style.flexDirection = 'column';
    
    return node;
  }

  static value(node: HTMLElement): TableBlotValue {
    const metricIdsStr = node.getAttribute('data-table-metric-ids') || '[]';
    const formulaColumnsStr = node.getAttribute('data-table-formula-columns') || '[]';
    const decimalPlacesStr = node.getAttribute('data-table-decimal-places');
    
    let metricIds: number[] = [];
    let formulaColumns: Array<{ name: string; formula: string }> = [];
    
    try {
      metricIds = JSON.parse(metricIdsStr);
    } catch (e) {
      console.warn('TableBlot: Failed to parse metricIds', e);
    }
    
    try {
      formulaColumns = JSON.parse(formulaColumnsStr);
    } catch (e) {
      console.warn('TableBlot: Failed to parse formulaColumns', e);
    }
    
    return {
      metricIds,
      startDate: node.getAttribute('data-table-start-date') || '',
      endDate: node.getAttribute('data-table-end-date') || '',
      decimalPlaces: decimalPlacesStr ? parseInt(decimalPlacesStr, 10) : 2,
      formulaColumns: formulaColumns.length > 0 ? formulaColumns : undefined,
      height: node.getAttribute('data-table-height') || '400px',
    };
  }

  constructor(scroll: any, domNode: HTMLElement) {
    if (!domNode || !(domNode instanceof HTMLElement)) {
      console.error('TableBlot constructor: domNode is not a valid HTMLElement', { domNode });
      throw new Error('TableBlot requires a valid HTMLElement as domNode');
    }
    
    super(scroll, domNode);
  }

  attach() {
    super.attach();
    this.renderTable();
    this.setupClickHandler();
  }

  setupClickHandler() {
    const domNode = this.domNode as HTMLElement;
    if (!domNode || !(domNode instanceof HTMLElement)) {
      return;
    }

    // 添加点击事件监听器
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      
      // 检查是否点击在调整大小的手柄上
      const isResizeHandle = target.closest('[data-resize-handle="true"]') !== null ||
                            target.getAttribute('data-resize-handle') === 'true';
      if (isResizeHandle) {
        return; // 让调整大小功能正常工作
      }
      
      // 检查点击目标是否是交互元素
      const isInteractiveElement = target.closest('button, input, select, textarea, a[href], table, th, td') !== null;
      
      // 检查是否在公式对话框中（更精确的检查）
      const formulaDialog = target.closest('[style*="position: absolute"][style*="zIndex: 30"]');
      const isInFormulaDialog = formulaDialog !== null;
      
      if (isInteractiveElement || isInFormulaDialog) {
        return;
      }
      
      // 获取Quill实例
      const quill = getGlobalQuillInstance();
      if (!quill) {
        return;
      }

      // 获取点击位置相对于blot的位置
      const rect = domNode.getBoundingClientRect();
      const clickY = e.clientY;
      
      // 检查是否点击在调整大小的手柄区域（底部8px区域）
      const resizeHandleHeight = 8;
      const isResizeHandleArea = clickY >= rect.bottom - resizeHandleHeight;
      
      // 如果点击的是调整大小的手柄区域，不处理（让调整大小功能正常工作）
      if (isResizeHandleArea) {
        return;
      }

      // 阻止默认行为
      e.preventDefault();
      e.stopPropagation();

      // 找到这个blot在文档中的位置
      const blot = (quill as any).scroll.find(domNode, true);
      if (!blot) {
        return;
      }

      const blotIndex = blot.offset((quill as any).scroll);
      const blotCenterY = rect.top + rect.height / 2;

      let targetIndex: number;
      if (clickY < blotCenterY) {
        targetIndex = blotIndex;
      } else {
        targetIndex = blotIndex + 1;
      }

      const docLength = quill.getLength();
      if (targetIndex < 0) {
        targetIndex = 0;
      } else if (targetIndex > docLength) {
        targetIndex = docLength;
      }

      // 检查当前焦点是否在输入框或对话框中，如果是则不设置 Quill 光标
      const activeElement = document.activeElement;
      const isInputFocused = activeElement && (
        activeElement.tagName === 'INPUT' ||
        activeElement.tagName === 'TEXTAREA' ||
        activeElement.closest('[style*="position: absolute"][style*="zIndex: 30"]') !== null
      );
      
      if (!isInputFocused) {
        setTimeout(() => {
          try {
            quill.setSelection(targetIndex, 0, 'user');
          } catch (error) {
            console.warn('TableBlot: Failed to set selection', error);
          }
        }, 0);
      }
    };

    // 处理键盘事件
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      
      // 如果是输入框或文本区域，直接返回，不阻止事件
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        return;
      }
      
      // 检查是否在公式对话框中（更精确的检查）
      const formulaDialog = target.closest('[style*="position: absolute"][style*="zIndex: 30"]');
      const isInFormulaDialog = formulaDialog !== null;
      if (isInFormulaDialog) {
        return;
      }
      
      const isInteractiveElement = target.isContentEditable ||
                                   target.closest('table, th, td') !== null;
      
      if (isInteractiveElement) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    domNode.addEventListener('click', handleClick, true);
    // 使用捕获阶段，但检查是否在输入框或对话框中，如果是则不处理
    domNode.addEventListener('keydown', handleKeyDown, true);
    domNode.addEventListener('keyup', handleKeyDown, true);
    
    (domNode as any).__tableBlotClickHandler = handleClick;
    (domNode as any).__tableBlotKeyHandler = handleKeyDown;
  }

  renderTable() {
    const domNode = this.domNode as HTMLElement;
    if (!domNode || !(domNode instanceof HTMLElement)) {
      console.warn('TableBlot: domNode is not a valid HTMLElement in renderTable', domNode);
      return;
    }
    
    const value = (this.constructor as typeof TableBlot).value(domNode);
    const tableHeight = value.height || '400px';
    
    // 从 DOM 属性读取高度（如果存在）
    const savedHeight = domNode.getAttribute('data-table-height');
    const finalHeight = savedHeight || tableHeight;
    
    if (!domNode.style.height || domNode.style.height === 'auto' || domNode.style.height === '0px') {
      domNode.style.height = finalHeight;
    }
    if (!domNode.style.minHeight || domNode.style.minHeight === 'auto' || domNode.style.minHeight === '0px') {
      domNode.style.minHeight = finalHeight;
    }
    
    // 确保 data-table-height 属性存在
    if (!domNode.getAttribute('data-table-height')) {
      domNode.setAttribute('data-table-height', finalHeight);
    }
    
    const quill = getGlobalQuillInstance();
    const editable = quill ? (quill.root as HTMLElement).contentEditable !== 'false' : false;
    
    // 创建 React 元素
    const formulaCols = value.formulaColumns || [];
    const tableElement = React.createElement(TableData, {
      metricIds: value.metricIds,
      startDate: value.startDate,
      endDate: value.endDate,
      decimalPlaces: value.decimalPlaces ?? 2,
      formulaColumns: formulaCols,
      height: finalHeight,
      tableDomNode: domNode,
      onHeightUpdate: (newHeight: string) => {
        // 只更新 DOM 属性，不调用 quill.update()
        // 原因：quill.update('user') 会触发 text-change 事件，导致编辑器组件执行保存等操作
        // 这可能导致 Blot 被重新创建，React 组件被重新挂载，从而触发重复请求和数据丢失
        // 高度信息已经保存在 DOM 属性中，下次加载时会从 DOM 属性读取（在 value() 方法中）
        domNode.setAttribute('data-table-height', newHeight);
        domNode.style.height = newHeight;
        domNode.style.minHeight = newHeight;
      },
      onConfigUpdate: (config) => {
        if (!quill) return;
        
        // 更新 DOM 属性
        domNode.setAttribute('data-table-metric-ids', JSON.stringify(config.metricIds));
        domNode.setAttribute('data-table-start-date', config.startDate);
        domNode.setAttribute('data-table-end-date', config.endDate);
        domNode.setAttribute('data-table-decimal-places', String(config.decimalPlaces ?? 2));
        if (config.formulaColumns) {
          domNode.setAttribute('data-table-formula-columns', JSON.stringify(config.formulaColumns));
        } else {
          domNode.removeAttribute('data-table-formula-columns');
        }
        
        // 找到这个 Blot 在文档中的位置
        const blot = (quill as any).scroll.find(domNode, true);
        if (blot) {
          const blotIndex = blot.offset((quill as any).scroll);
          const currentValue = (this.constructor as typeof TableBlot).value(domNode);
          
          const newValue: TableBlotValue = {
            ...currentValue,
            ...config,
          };
          
          const currentSelection = quill.getSelection();
          
          try {
            quill.deleteText(blotIndex, 1, 'silent');
            quill.insertEmbed(blotIndex, 'table', newValue, 'user');
            
            setTimeout(() => {
              const currentDelta = quill.getContents();
              if (typeof (quill as any).emitter !== 'undefined' && (quill as any).emitter) {
                (quill as any).emitter.emit('text-change', currentDelta, currentDelta, 'user');
              }
            }, 10);
            
            if (currentSelection) {
              const newIndex = currentSelection.index <= blotIndex ? currentSelection.index : currentSelection.index;
              quill.setSelection(newIndex, 0, 'silent');
            }
          } catch (error) {
            console.warn('TableBlot: Failed to update via format API', error);
            setTimeout(() => {
              this.renderTable();
            }, 50);
            
            if (typeof (quill as any).update === 'function') {
              (quill as any).update('user');
            }
          }
        }
      },
      onDelete: () => {
        if (!quill) return;
        
        const blot = (quill as any).scroll.find(domNode, true);
        if (blot) {
          const blotIndex = blot.offset((quill as any).scroll);
          if (blotIndex !== null && blotIndex !== undefined) {
            quill.deleteText(blotIndex, 1, 'user');
            
            const length = quill.getLength();
            if (length > 1) {
              const newIndex = Math.min(blotIndex, length - 1);
              quill.setSelection(newIndex, 0, 'user');
            }
          }
        }
      },
    });
    
    if (this.reactRoot) {
      this.reactRoot.render(tableElement);
    } else {
      this.reactRoot = createRoot(domNode);
      this.reactRoot.render(tableElement);
    }
  }

  detach() {
    const domNode = this.domNode as HTMLElement;
    if (domNode && (domNode as any).__tableBlotClickHandler) {
      const handler = (domNode as any).__tableBlotClickHandler;
      domNode.removeEventListener('click', handler, true);
      delete (domNode as any).__tableBlotClickHandler;
    }
    
    if (domNode && (domNode as any).__tableBlotKeyHandler) {
      const handler = (domNode as any).__tableBlotKeyHandler;
      domNode.removeEventListener('keydown', handler, true);
      domNode.removeEventListener('keyup', handler, true);
      delete (domNode as any).__tableBlotKeyHandler;
    }

    if (this.reactRoot) {
      const rootToUnmount = this.reactRoot;
      this.reactRoot = null;
      setTimeout(() => {
        try {
          rootToUnmount.unmount();
        } catch (error) {
          console.warn('TableBlot: Error unmounting React root', error);
        }
      });
    }
    super.detach();
  }

  // 静态方法：注册 TableBlot
  static register(QuillClass?: typeof Quill, quillInstance?: Quill) {
    if (TableBlot.isRegistered) {
      return;
    }

    TableBlot.isRegistered = true;

    try {
      Quill.register(TableBlot, true);
    } catch (e: any) {
      TableBlot.isRegistered = false;
      if (e?.message && (e.message.includes('already registered') || e.message.includes('Cannot overwrite'))) {
        TableBlot.isRegistered = true;
        return;
      }
      console.log('TableBlot registration failed:', e);
    }
  }
}

