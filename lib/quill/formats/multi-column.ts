// Quill 自定义 Blot 用于渲染多列布局组件
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import Quill from 'quill';
import MultiColumnLayout from '@/components/MultiColumnLayout';
import { getGlobalQuillInstance } from '@/lib/quill/utils/quill-instance';

// 获取 BlockEmbed 类
const BlockEmbed = Quill.import('blots/block/embed') as any;

export type MultiColumnValue = {
  columns: number;
  rows: number;
  height: string;
  items: Array<{
    columnIndex: number;
    cellId?: string; // 新格式：行-列 ID，如 "0-1"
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
    private cachedQuillInstance: Quill | null = null; // 缓存 Quill 实例，避免频繁查找
    private itemsRef: { current: MultiColumnValue['items'] } = { current: [] }; // 使用 ref 存储最新的 items 状态
    
    constructor(scroll: any, domNode: HTMLElement) {

        super(scroll, domNode);
      }

    attach() {

      super.attach();
      // 延迟渲染，确保 DOM 已经完全插入到 Quill 的文档树中
      // 根据 Parchment 文档，attach() 在 DOM 节点插入后调用，但此时可能还未完全挂载到 .ql-container
      setTimeout(() => {
        this.renderLayout();
        this.setupClickHandler();
      }, 0);
    }

    setupClickHandler() {
      const domNode = this.domNode as HTMLElement;
      if (!domNode || !(domNode instanceof HTMLElement)) {
        return;
      }

      // 添加点击事件监听器，阻止光标出现在blot所在的行
      const handleClick = (e: MouseEvent) => {
        // 获取Quill实例
        const quill = this.cachedQuillInstance || getGlobalQuillInstance() 
        if (!quill) {
          return;
        }

        // 获取点击位置相对于blot的位置
        const rect = domNode.getBoundingClientRect();
        const clickX = e.clientX;
        const clickY = e.clientY;

        // 检查点击是否在MultiColumnLayout内部的可交互元素上
        // 如果点击在单元格内部，可能是在操作内容，不处理
        const target = e.target as HTMLElement;
        // 检查是否点击在multi-column-mount内部（这是MultiColumnLayout的挂载点）
        const mount = domNode.querySelector('.multi-column-mount');
        if (mount && mount.contains(target)) {
          // 如果点击在挂载点内部，可能是点击了单元格内容，不处理
          // 但如果是点击在空白区域，应该处理
          // 这里我们只处理点击在blot边缘区域的情况
          
          // 检查是否点击在边缘区域（左右各10px，上下各10px）
          const edgeThreshold = 10;
          const isOnEdge = 
            clickX < rect.left + edgeThreshold ||
            clickX > rect.right - edgeThreshold ||
            clickY < rect.top + edgeThreshold ||
            clickY > rect.bottom - edgeThreshold;
          
          // 如果不在边缘区域，不处理（让MultiColumnLayout处理）
          if (!isOnEdge) {
            return;
          }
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
            console.warn('MultiColumnBlot: Failed to set selection', error);
          }
        }, 0);
      };

      // 使用capture阶段捕获事件，确保在其他处理之前处理
      domNode.addEventListener('click', handleClick, true);
      
      // 保存事件处理器引用，以便在detach时清理
      (domNode as any).__multiColumnBlotClickHandler = handleClick;
    }
    static create(value: MultiColumnValue) {

      if (!value || typeof value !== 'object') {
        console.warn('MultiColumnBlot.create: Invalid value', value);
        value = { columns: 2, rows: 1, height: '500px', items: [] } as MultiColumnValue;
      }

      const node = document.createElement(this.tagName);
      
      if (!node || !(node instanceof HTMLElement)) {
        console.error('MultiColumnBlot.create: Failed to create node');
        return document.createElement('div');
      }

      node.setAttribute('data-columns', value.columns.toString());
      node.setAttribute('data-rows', (value.rows || 1).toString());
      node.setAttribute('data-height', value.height);
      node.setAttribute('data-items', JSON.stringify(value.items || []));
      node.classList.add('ql-multi-column-wrapper');

      // 设置样式，使其占据文档流空间
      // height 是每个单元格的高度，总高度 = 行数 * 每个单元格高度 + gap + padding
      const cellHeight = value.height || '500px';
      const cellHeightNum = parseInt(cellHeight.replace('px', '')) || 200;
      const gap = 8; // gap 是 8px
      const padding = 16; // padding 是 8px * 2
      const rowsCount = value.rows || 1;
      const totalHeight = rowsCount * cellHeightNum + (rowsCount - 1) * gap + padding;
      
      node.style.position = 'relative';
      node.style.width = '100%';
      node.style.height = `${totalHeight}px`;
      node.style.minHeight = `${totalHeight}px`;
      node.style.margin = '0';
      node.style.padding = '0';
      node.style.overflow = 'visible';

      return node;
    }

    static value(node: HTMLElement): MultiColumnValue {

      const columns = parseInt(node.getAttribute('data-columns') || '2', 10);
      const rows = parseInt(node.getAttribute('data-rows') || '1', 10);
      const height = node.getAttribute('data-height') || '500px'; // 每个单元格的高度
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

      return { columns, rows, height, items };
    }

 

   

    renderLayout() {

      const domNode = this.domNode as HTMLElement;
      if (!domNode || !(domNode instanceof HTMLElement)) {
        console.warn('MultiColumnBlot: domNode is not a valid HTMLElement');
        return;
      }
      
      const value = (this.constructor as typeof MultiColumnBlot).value(domNode);

      // 更新 ref 存储最新的 items 状态
      this.itemsRef.current = value.items;
      
      // 获取 Quill 实例：优先使用全局实例（无需 DOM 查找）
      // 根据 Parchment 文档，Blot 的注册只是注册类定义，不会自动挂载
      // 挂载是在 Quill 插入内容时自动调用的（create -> constructor -> attach）
      let quill: Quill | null = this.cachedQuillInstance || getGlobalQuillInstance();

      // 如果全局实例不存在，尝试通过 DOM 查找（向后兼容）
      if (!quill) {
        quill = getGlobalQuillInstance()
      }

      // 如果找到了实例，缓存它
      if (quill) {
        this.cachedQuillInstance = quill;
      } else if (this.cachedQuillInstance) {
        // 如果当前找不到，但之前有缓存，使用缓存的实例
        quill = this.cachedQuillInstance;
      }

      if (!quill) {
        // 只在完全没有实例时才警告
        if (process.env.NODE_ENV === 'development') {
          console.warn('MultiColumnBlot: Quill instance not found', {
            hasGlobalInstance: !!getGlobalQuillInstance(),
            hasContainerElement: !!domNode.closest('.ql-container'),
            hasEditorElement: !!domNode.closest('.ql-editor'),
            domNodeClass: domNode.className,
          });
        }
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

      const editable = (quill.root as HTMLElement).contentEditable !== 'false';

      // 获取编辑配置回调（从 Quill 实例上获取）
      const onEditConfig = (quill as any).__multiColumnEditConfigCallback;
      
      // 包装 onEditConfig，传递当前 Blot 的 DOM 节点
      const wrappedOnEditConfig = onEditConfig ? (config: {
        columns: number;
        rows: number;
        height: string;
      }) => {
        onEditConfig(config, domNode);
      } : undefined;
      
      const layoutElement = React.createElement(MultiColumnLayout, {
        columns: value.columns,
        rows: value.rows || 1,
        height: value.height,
        items: value.items,
        editable,
        quillInstance: quill,
        onEditConfig: wrappedOnEditConfig,
        multiColumnConfig: {
          columns: value.columns,
          rows: value.rows || 1,
          height: value.height,
          items: value.items,
        },
        multiColumnDomNode: domNode,
        onConfigUpdate: (newConfig: { columns: number; rows: number; height: string }) => {
          // 从 ref 读取最新的 items 状态
          const currentItems = [...this.itemsRef.current];
          
          // 如果只是扩展行数（列数不变），保留所有现有的 cellId
          // 只有在列数改变时才重新分配 cellId
          if (newConfig.columns === value.columns) {
            // 列数不变，只扩展行数：保留所有现有的 cellId，只更新行数和高度
            const updatedValue: MultiColumnValue = {
              columns: value.columns,
              rows: newConfig.rows,
              height: newConfig.height,
              items: currentItems,
            };
            
            // 更新 ref
            this.itemsRef.current = currentItems;
            
            // 更新 DOM 属性
            const cellHeight = updatedValue.height || '500px';
            const cellHeightNum = parseInt(cellHeight.replace('px', '')) || 200;
            const gap = 8;
            const padding = 16;
            const rowsCount = updatedValue.rows || 1;
            const totalHeight = rowsCount * cellHeightNum + (rowsCount - 1) * gap + padding;
            
            domNode.setAttribute('data-columns', updatedValue.columns.toString());
            domNode.setAttribute('data-rows', updatedValue.rows.toString());
            domNode.setAttribute('data-height', updatedValue.height);
            domNode.setAttribute('data-items', JSON.stringify(updatedValue.items));
            domNode.style.height = `${totalHeight}px`;
            domNode.style.minHeight = `${totalHeight}px`;

            // 重新渲染
            this.renderLayout();

            // 通知 Quill 内容已更改
            if (quill && typeof (quill as any).update === 'function') {
              (quill as any).update('user');
            }
            return;
          }
          
          // 列数改变：重新计算所有 items 的 cellId，按照新的列数重新分配位置
          // 首先，收集所有有效的 items（有内容的）
          const validItems = currentItems.filter(item => item.type && item.data);
          
          // 按照旧的布局顺序排序 items（基于旧的 cellId 或 columnIndex）
          // 如果 item 有 cellId，解析它；否则使用 columnIndex
          const sortedItems = validItems.sort((a, b) => {
            let aRow = 0, aCol = 0, bRow = 0, bCol = 0;
            
            if ((a as any).cellId) {
              const [rowStr, colStr] = (a as any).cellId.split('-');
              aRow = parseInt(rowStr, 10);
              aCol = parseInt(colStr, 10);
            } else {
              // 兼容旧格式：使用 columnIndex
              // 假设旧布局的列数
              const oldColumns = value.columns;
              const oldIndex = a.columnIndex;
              aRow = Math.floor(oldIndex / oldColumns);
              aCol = oldIndex % oldColumns;
            }
            
            if ((b as any).cellId) {
              const [rowStr, colStr] = (b as any).cellId.split('-');
              bRow = parseInt(rowStr, 10);
              bCol = parseInt(colStr, 10);
            } else {
              // 兼容旧格式
              const oldColumns = value.columns;
              const oldIndex = b.columnIndex;
              bRow = Math.floor(oldIndex / oldColumns);
              bCol = oldIndex % oldColumns;
            }
            
            // 按行优先排序
            if (aRow !== bRow) {
              return aRow - bRow;
            }
            return aCol - bCol;
          });
          
          // 根据新的列数重新分配 cellId
          const newItems = sortedItems.map((item, index) => {
            const newRowIndex = Math.floor(index / newConfig.columns);
            const newColumnIndex = index % newConfig.columns;
            const newCellId = `${newRowIndex}-${newColumnIndex}`;
            
            return {
              ...item,
              columnIndex: newColumnIndex,
              cellId: newCellId,
            };
          });
          
          // 更新 ref
          this.itemsRef.current = newItems;
          
          // 更新配置
          const updatedValue: MultiColumnValue = {
            ...value,
            columns: newConfig.columns,
            rows: newConfig.rows,
            height: newConfig.height, // 每个单元格的高度
            items: newItems,
          };

          // 更新 DOM 属性
          // height 是每个单元格的高度，总高度 = 行数 * 每个单元格高度 + gap + padding
          const cellHeight = updatedValue.height || '500px';
          const cellHeightNum = parseInt(cellHeight.replace('px', '')) || 200;
          const gap = 8;
          const padding = 16;
          const rowsCount = updatedValue.rows || 1;
          const totalHeight = rowsCount * cellHeightNum + (rowsCount - 1) * gap + padding;
          
          domNode.setAttribute('data-columns', updatedValue.columns.toString());
          domNode.setAttribute('data-rows', updatedValue.rows.toString());
          domNode.setAttribute('data-height', updatedValue.height);
          domNode.setAttribute('data-items', JSON.stringify(updatedValue.items));
          domNode.style.height = `${totalHeight}px`;
          domNode.style.minHeight = `${totalHeight}px`;

          // 重新渲染
          this.renderLayout();

          // 通知 Quill 内容已更改
          if (quill && typeof (quill as any).update === 'function') {
            (quill as any).update('user');
          }
        },
        onItemInsert: (cellId: string, type: 'image' | 'chart', data: any) => {
          // 从 ref 读取最新的 items 状态（总是最新的）
          const currentItems = [...this.itemsRef.current];
          
          // 解析 cellId 为 rowIndex 和 columnIndex
          const [rowIndexStr, columnIndexStr] = cellId.split('-');
          const rowIndex = parseInt(rowIndexStr, 10);
          const columnIndex = parseInt(columnIndexStr, 10);
          
          // 查找是否已存在该 cellId 的 item（精确匹配 cellId）
          const existingIndex = currentItems.findIndex(item => {
            // 优先使用 cellId 精确匹配
            if ((item as any).cellId === cellId) return true;
            return false;
          });
          
          // 更新或添加 item
          const newItem = { columnIndex, cellId, type, data };
          if (existingIndex >= 0) {
            // 更新现有 item
            currentItems[existingIndex] = newItem;
          } else {
            // 添加新 item
            currentItems.push(newItem);
          }
          
          // 更新 ref
          this.itemsRef.current = currentItems;
          
          // 更新 DOM
          domNode.setAttribute('data-items', JSON.stringify(currentItems));
          
          // 重新渲染
          this.renderLayout();
          
          // 通知 Quill 内容已更改
          if (quill && typeof (quill as any).update === 'function') {
            (quill as any).update('user');
          }
        },
        onItemRemove: (cellId: string) => {
          // 从 ref 读取最新的 items 状态
          const currentItems = [...this.itemsRef.current];
          
          // 移除 item
          const newItems = currentItems.filter(item => {
            // 优先使用 cellId 匹配
            if ((item as any).cellId === cellId) return false;
            // 兼容旧格式：如果没有 cellId，解析 cellId 并匹配 columnIndex
            // 但这样不够精确，所以只匹配有 cellId 的
            return true;
          });

          // 更新 ref
          this.itemsRef.current = newItems;
          
          // 更新 value
          const updatedValue: MultiColumnValue = {
            columns: value.columns,
            rows: value.rows || 1,
            height: value.height,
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
        onItemSwap: (sourceCellId: string, targetCellId: string) => {
          // 从 ref 读取最新的 items 状态
          const newItems = [...this.itemsRef.current];
          
          // 解析 cellId 获取行列索引
          const [sourceRowStr, sourceColStr] = sourceCellId.split('-');
          const [targetRowStr, targetColStr] = targetCellId.split('-');
          const sourceRow = parseInt(sourceRowStr, 10);
          const sourceCol = parseInt(sourceColStr, 10);
          const targetRow = parseInt(targetRowStr, 10);
          const targetCol = parseInt(targetColStr, 10);
          
          // 查找源单元格和目标单元格的 item
          const sourceItemIndex = newItems.findIndex(item => {
            if ((item as any).cellId === sourceCellId) return true;
            // 兼容旧格式
            if (!(item as any).cellId && item.columnIndex === sourceCol) {
              // 需要判断是否在同一行，这里简化处理
              return true;
            }
            return false;
          });
          
          const targetItemIndex = newItems.findIndex(item => {
            if ((item as any).cellId === targetCellId) return true;
            // 兼容旧格式
            if (!(item as any).cellId && item.columnIndex === targetCol) {
              return true;
            }
            return false;
          });
          
          // 获取源和目标 item
          const sourceItem = sourceItemIndex >= 0 ? newItems[sourceItemIndex] : null;
          const targetItem = targetItemIndex >= 0 ? newItems[targetItemIndex] : null;
          
          if (sourceItem) {
            // 更新源 item 的 cellId 和 columnIndex 为目标位置
            const updatedSourceItem: MultiColumnValue['items'][0] = {
              ...sourceItem,
              columnIndex: targetCol,
              cellId: targetCellId,
              type: sourceItem.type ?? null,
              data: sourceItem.data ?? null,
            };
            
            if (targetItemIndex >= 0 && targetItem) {
              // 如果目标位置有内容，交换
              const updatedTargetItem: MultiColumnValue['items'][0] = {
                ...targetItem,
                columnIndex: sourceCol,
                cellId: sourceCellId,
                type: targetItem.type ?? null,
                data: targetItem.data ?? null,
              };
              newItems[sourceItemIndex] = updatedTargetItem;
              newItems[targetItemIndex] = updatedSourceItem;
            } else {
              // 如果目标位置为空，移动源 item 到目标位置
              newItems[sourceItemIndex] = updatedSourceItem;
            }
          } else if (targetItem) {
            // 如果源位置为空但目标位置有内容，移动目标 item 到源位置
            const updatedTargetItem: MultiColumnValue['items'][0] = {
              ...targetItem,
              columnIndex: sourceCol,
              cellId: sourceCellId,
              type: targetItem.type ?? null,
              data: targetItem.data ?? null,
            };
            newItems[targetItemIndex] = updatedTargetItem;
          }
          
          // 更新 ref
          this.itemsRef.current = newItems;
          
          // 更新 value
          const updatedValue: MultiColumnValue = {
            columns: value.columns,
            rows: value.rows || 1,
            height: value.height,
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
        onRemove: editable ? () => {
          // 删除整个多列布局
          if (quill && domNode) {
            try {
              // 找到当前 Blot 在 Quill 中的索引
              const blot = (quill as any).scroll.find(domNode, true);
              if (blot) {
                const blotIndex = blot.offset((quill as any).scroll);
                if (blotIndex !== null && blotIndex !== undefined && blotIndex >= 0) {
                  // 删除这个 blot（BlockEmbed 的长度通常是 1）
                  quill.deleteText(blotIndex, 1, 'user');
                  
                  // 如果删除后还有内容，将光标设置到删除位置
                  const length = quill.getLength();
                  if (length > 1) {
                    const newIndex = Math.min(blotIndex, length - 1);
                    quill.setSelection(newIndex, 0, 'user');
                  }
                }
              }
            } catch (error) {
              console.warn('MultiColumnBlot: Error removing layout', error);
            }
          }
        } : undefined,
      });

      // 如果 root 已存在，直接更新；否则创建新的 root
      if (this.reactRoot) {
        this.reactRoot.render(layoutElement);

      } else {
        this.reactRoot = createRoot(mount);
        this.reactRoot.render(layoutElement);

      }
    }

    detach() {
      // 清理点击事件监听器
      const domNode = this.domNode as HTMLElement;
      if (domNode && (domNode as any).__multiColumnBlotClickHandler) {
        const handler = (domNode as any).__multiColumnBlotClickHandler;
        domNode.removeEventListener('click', handler, true);
        delete (domNode as any).__multiColumnBlotClickHandler;
      }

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
      // 清理缓存的 Quill 实例
      this.cachedQuillInstance = null;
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

      }
    }
}


