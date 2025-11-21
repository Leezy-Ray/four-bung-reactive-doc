// Quill 自定义 Blot 用于渲染文件链接
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import Quill from 'quill';
import FileLinkComponent from '@/components/FileLink';
import { getQuillInstanceFromNode } from '@/lib/quill/utils/quill-instance';

// 获取 BlockEmbed 类
const BlockEmbed = Quill.import('blots/block/embed') as any;

// 文件 Blot 的值类型
export type FileBlotValue = {
  id?: number; // 文件 ID（数据库中的 ID）
  url: string; // 文件 URL
  fileName: string; // 文件名
  fileSize?: number; // 文件大小
  fileType?: string; // 文件类型
};

// 直接声明 FileBlot 类
export class FileBlot extends BlockEmbed {
  static blotName = 'file';
  static tagName = 'div';
  static className = 'ql-file';
  
  // 静态标志，用于跟踪是否已经注册过
  private static isRegistered = false;
  
  private reactRoot: Root | null = null;

  static create(value: FileBlotValue) {
    // 确保 value 是有效的
    if (!value || typeof value !== 'object') {
      console.warn('FileBlot.create: Invalid value', value);
      value = { url: '', fileName: '未命名文件' };
    }
    
    const node = document.createElement(this.tagName);
    
    // 确保节点已创建
    if (!node || !(node instanceof HTMLElement)) {
      console.error('FileBlot.create: Failed to create node');
      return document.createElement('div');
    }
    
    node.setAttribute('data-file-id', value.id?.toString() || '');
    node.setAttribute('data-file-url', value.url || '');
    node.setAttribute('data-file-name', value.fileName || '未命名文件');
    node.setAttribute('data-file-size', value.fileSize?.toString() || '');
    node.setAttribute('data-file-type', value.fileType || '');
    node.classList.add(this.className);
    node.classList.add('ql-file-wrapper');
    
    // 设置样式，使其占据文档流空间
    node.style.position = 'relative';
    node.style.width = '100%';
    node.style.minHeight = '40px';
    node.style.margin = '8px 0';
    node.style.padding = '0';
    node.style.overflow = 'visible';
    
    return node;
  }

  static value(node: HTMLElement): FileBlotValue {
    return {
      id: node.getAttribute('data-file-id') ? parseInt(node.getAttribute('data-file-id')!) : undefined,
      url: node.getAttribute('data-file-url') || '',
      fileName: node.getAttribute('data-file-name') || '未命名文件',
      fileSize: node.getAttribute('data-file-size') ? parseInt(node.getAttribute('data-file-size')!) : undefined,
      fileType: node.getAttribute('data-file-type') || '',
    };
  }

  constructor(scroll: any, domNode: HTMLElement) {
    // Quill 的 BlockEmbed 标准构造函数签名: constructor(scroll, domNode)
    if (!domNode || !(domNode instanceof HTMLElement)) {
      console.error('FileBlot constructor: domNode is not a valid HTMLElement', { domNode });
      throw new Error('FileBlot requires a valid HTMLElement as domNode');
    }
    
    super(scroll, domNode);
  }

  attach() {
    super.attach();
    // 延迟渲染，确保 DOM 已经完全准备好
    setTimeout(() => {
      this.renderFile();
    }, 0);
  }

  renderFile() {
    const domNode = this.domNode as HTMLElement;
    if (!domNode || !(domNode instanceof HTMLElement)) {
      console.warn('FileBlot: domNode is not a valid HTMLElement');
      return;
    }
    
    const value = (this.constructor as typeof FileBlot).value(domNode);

    // 获取 Quill 实例
    let quill: Quill | null = getQuillInstanceFromNode(domNode);

    if (!quill) {
      console.warn('FileBlot: Quill instance not found');
      return;
    }

    // 创建挂载点
    let mount = domNode.querySelector('.file-mount') as HTMLElement;
    if (!mount) {
      mount = document.createElement('div');
      mount.className = 'file-mount';
      mount.style.width = '100%';
      mount.style.height = '100%';
      domNode.appendChild(mount);
    }

    const editable = (quill.root as HTMLElement).contentEditable !== 'false';

    const fileElement = React.createElement(FileLinkComponent, {
      id: value.id,
      url: value.url,
      fileName: value.fileName,
      fileSize: value.fileSize,
      fileType: value.fileType,
      editable,
    });

    // 如果 root 已存在，直接更新；否则创建新的 root
    if (this.reactRoot) {
      this.reactRoot.render(fileElement);
    } else {
      this.reactRoot = createRoot(mount);
      this.reactRoot.render(fileElement);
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
          console.warn('FileBlot: Error unmounting React root', error);
        }
      });
    }
    super.detach();
  }

  // 静态方法：注册 FileBlot
  static register(QuillClass?: typeof Quill, quillInstance?: Quill) {
    // 检查是否已经注册过，避免重复注册导致无限递归
    if (FileBlot.isRegistered) {
      return;
    }

    // 在调用 Quill.register 之前就设置标志，防止 Quill.register 内部调用 register 时导致递归
    FileBlot.isRegistered = true;

    try {
      // 直接注册 Blot 类，Quill 会根据 static blotName 自动识别
      Quill.register(FileBlot, true);
    } catch (e: any) {
      // 如果注册失败，重置标志
      FileBlot.isRegistered = false;
      // 如果已经注册过，忽略错误并重新设置标志
      if (e?.message && (e.message.includes('already registered') || e.message.includes('Cannot overwrite'))) {
        FileBlot.isRegistered = true;
        return;
      }
      console.log('FileBlot registration failed:', e);
    }
  }
}

