// Quill 自定义 Blot 用于渲染多列布局组件
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import Quill from 'quill';
import MultiColumnLayout from '@/components/MultiColumnLayout';
import { getQuillInstanceFromNode } from '@/lib/quill/utils/quill-instance';

// 获取 BlockEmbed 类
const BlockEmbed = Quill.import('blots/block/embed') as any;

export type MultiColumnValue = {
  columns: number;
  height: string;
  items: Array<{
    columnIndex: number;
    type: 'image' | 'chart' | null;
    data: any;
  }>;
};

// 直接声明 MultiColumnBlot 类
export class MultiColumnBlot extends BlockEmbed {
    static blotName = 'multiColumn';
    static tagName = 'div';
    static className = 'ql-multi-column';
    
    // 静态标志，用于跟踪是否已经注册过
    private static isRegistered = false;
    
    private reactRoot: Root | null = null;
    constructor(scroll: any, domNode: HTMLElement) {
        super(scroll, domNode);
      }

    attach() {
      super.attach();
      // 延迟渲染，确保 DOM 已经完全准备好
      setTimeout(() => {
        this.renderLayout();
      }, 0);
    }
    static create(value: MultiColumnValue) {
      if (!value || typeof value !== 'object') {
        console.warn('MultiColumnBlot.create: Invalid value', value);
        value = { columns: 2, height: '500px', items: [] } as MultiColumnValue;
      }

      const node = document.createElement(this.tagName);
      
      if (!node || !(node instanceof HTMLElement)) {
        console.error('MultiColumnBlot.create: Failed to create node');
        return document.createElement('div');
      }

      node.setAttribute('data-columns', value.columns.toString());
      node.setAttribute('data-height', value.height);
      node.setAttribute('data-items', JSON.stringify(value.items || []));
      node.classList.add('ql-multi-column-wrapper');

      // 设置样式，使其占据文档流空间
      node.style.position = 'relative';
      node.style.width = '100%';
      node.style.height = value.height;
      node.style.minHeight = value.height;
      node.style.margin = '0';
      node.style.padding = '0';
      node.style.overflow = 'visible';

      return node;
    }

    static value(node: HTMLElement): MultiColumnValue {
      const columns = parseInt(node.getAttribute('data-columns') || '2', 10);
      const height = node.getAttribute('data-height') || '500px';
      const items: MultiColumnValue['items'] = [];

      // 从 DOM 中读取 items（如果有保存的话）
      const itemsData = node.getAttribute('data-items');
      if (itemsData) {
        try {
          const parsed = JSON.parse(itemsData);
          if (Array.isArray(parsed)) {
            items.push(...parsed);
          }
        } catch (e) {
          console.warn('Failed to parse items data', e);
        }
      }

      return { columns, height, items };
    }

 

   

    renderLayout() {
      const domNode = this.domNode as HTMLElement;
      if (!domNode || !(domNode instanceof HTMLElement)) {
        console.warn('MultiColumnBlot: domNode is not a valid HTMLElement');
        return;
      }
      
      const value = (this.constructor as typeof MultiColumnBlot).value(domNode);

      // 获取 Quill 实例：直接从 WeakMap 中获取，无需 DOM 查找
      // 这样更高效，也更可靠
      let quill: Quill | null = getQuillInstanceFromNode(domNode);


      if (!quill) {
        console.warn('MultiColumnBlot: Quill instance not found', {
          hasContainerElement: !!domNode.closest('.ql-container'),
          hasEditorElement: !!domNode.closest('.ql-editor'),
          domNodeClass: domNode.className,
        });
        return;
      }

      // 创建挂载点
      let mount = domNode.querySelector('.multi-column-mount') as HTMLElement;
      if (!mount) {
        mount = document.createElement('div');
        mount.className = 'multi-column-mount';
        mount.style.width = '100%';
        mount.style.height = '100%';
        domNode.appendChild(mount);
      }

      const editable = quill.isEnabled();

      const layoutElement = React.createElement(MultiColumnLayout, {
        columns: value.columns,
        height: value.height,
        items: value.items,
        editable,
        onItemInsert: (columnIndex: number, type: 'image' | 'chart', data: any) => {
          // 更新 items（用于在 MultiColumnLayout 中显示）
          const newItems = [...value.items];
          const existingIndex = newItems.findIndex(item => item.columnIndex === columnIndex);
          
          if (existingIndex >= 0) {
            newItems[existingIndex] = { columnIndex, type, data };
          } else {
            newItems.push({ columnIndex, type, data });
          }

          // 更新 value
          const updatedValue: MultiColumnValue = {
            ...value,
            items: newItems,
          };

          // 更新 DOM 属性
          domNode.setAttribute('data-columns', updatedValue.columns.toString());
          domNode.setAttribute('data-height', updatedValue.height);
          domNode.setAttribute('data-items', JSON.stringify(updatedValue.items));

          // 重新渲染
          this.renderLayout();

          // 通知 Quill 内容已更改
          if (quill && typeof (quill as any).update === 'function') {
            (quill as any).update('user');
          }
        },
        onItemRemove: (columnIndex: number) => {
          // 移除 item
          const newItems = value.items.filter(item => item.columnIndex !== columnIndex);

          // 更新 value
          const updatedValue: MultiColumnValue = {
            ...value,
            items: newItems,
          };

          // 更新 DOM 属性
          domNode.setAttribute('data-items', JSON.stringify(updatedValue.items));

          // 重新渲染
          this.renderLayout();

          // 通知 Quill 内容已更改
          if (quill && typeof (quill as any).update === 'function') {
            (quill as any).update('user');
          }
        },
      });

      // 如果 root 已存在，直接更新；否则创建新的 root
      if (this.reactRoot) {
        this.reactRoot.render(layoutElement);
        console.log('MultiColumnBlot: React component updated');
      } else {
        this.reactRoot = createRoot(mount);
        this.reactRoot.render(layoutElement);
        console.log('MultiColumnBlot: React component created and rendered', { mount, layoutElement });
      }
    }

    detach() {
      if (this.reactRoot) {
        const rootToUnmount = this.reactRoot;
        this.reactRoot = null;
        // 延迟卸载，确保 React 有足够时间清理
        setTimeout(() => {
          try {
            rootToUnmount.unmount();
          } catch (error) {
            console.warn('MultiColumnBlot: Error unmounting React root', error);
          }
        });
      }
      super.detach();
    }

    // 静态方法：注册 MultiColumnBlot
    static register(QuillClass?: typeof Quill, quillInstance?: Quill) {
      // 检查是否已经注册过，避免重复注册导致无限递归
      if (MultiColumnBlot.isRegistered) {
        return;
      }

      // 在调用 Quill.register 之前就设置标志，防止 Quill.register 内部调用 register 时导致递归
      MultiColumnBlot.isRegistered = true;

      try {
        // 直接注册 Blot 类，Quill 会根据 static blotName 自动识别
        Quill.register(MultiColumnBlot, true);
      } catch (e: any) {
        // 如果注册失败，重置标志
        MultiColumnBlot.isRegistered = false;
        // 如果已经注册过，忽略错误并重新设置标志
        if (e?.message && (e.message.includes('already registered') || e.message.includes('Cannot overwrite'))) {
          MultiColumnBlot.isRegistered = true;
          return;
        }
        console.log('MultiColumnBlot registration failed:', e);
      }
    }
}


