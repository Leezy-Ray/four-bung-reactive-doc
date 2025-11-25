// Quill 自定义 Blot 用于渲染图片组件（支持拖拽调整高度）
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import Quill from 'quill';
import { getQuillInstanceFromNode } from '@/lib/quill/utils/quill-instance';

// 获取 BlockEmbed 类
const BlockEmbed = Quill.import('blots/block/embed') as any;

// 图片 Blot 的值类型
export type ImageBlotValue = {
  src: string;
  alt?: string;
  height?: string; // 图片高度
};

// 直接声明 ImageBlot 类
export class ImageBlot extends BlockEmbed {
  static blotName = 'image';
  static tagName = 'div';
  static className = 'ql-image-wrapper';
  
  // 静态标志，用于跟踪是否已经注册过
  private static isRegistered = false;
  
  private reactRoot: Root | null = null;

  static create(value: string | ImageBlotValue) {
    // 兼容旧格式：如果 value 是字符串，转换为对象
    let imageValue: ImageBlotValue;
    if (typeof value === 'string') {
      imageValue = { src: value, height: '400px' };
    } else {
      imageValue = value || { src: '', height: '400px' };
    }
    
    const node = document.createElement(this.tagName);
    
    // 确保节点已创建
    if (!node || !(node instanceof HTMLElement)) {
      console.error('ImageBlot.create: Failed to create node');
      return document.createElement('div');
    }
    
    const imageHeight = imageValue.height || '400px';
    node.setAttribute('data-image-src', imageValue.src);
    node.setAttribute('data-image-alt', imageValue.alt || '');
    node.setAttribute('data-image-height', imageHeight);
    node.classList.add(this.className);
    
    // 设置样式
    node.style.position = 'relative';
    node.style.width = '100%';
    node.style.height = imageHeight;
    node.style.minHeight = imageHeight;
    node.style.margin = '0';
    node.style.padding = '0';
    node.style.overflow = 'visible';
    node.style.display = 'flex';
    node.style.flexDirection = 'column';
    node.style.alignItems = 'center';
    node.style.justifyContent = 'center';
    
    return node;
  }

  static value(node: HTMLElement): string | ImageBlotValue {
    const src = node.getAttribute('data-image-src') || '';
    const alt = node.getAttribute('data-image-alt') || '';
    const height = node.getAttribute('data-image-height') || '400px';
    
    // 如果只有 src，返回字符串（兼容旧格式）
    if (!alt && height === '400px') {
      return src;
    }
    
    return { src, alt, height };
  }

  constructor(scroll: any, domNode: HTMLElement) {
    if (!domNode || !(domNode instanceof HTMLElement)) {
      console.error('ImageBlot constructor: domNode is not a valid HTMLElement', { domNode });
      throw new Error('ImageBlot requires a valid HTMLElement as domNode');
    }
    
    super(scroll, domNode);
  }

  attach() {
    super.attach();
    this.renderImage();
  }

  renderImage() {
    const domNode = this.domNode as HTMLElement;
    if (!domNode || !(domNode instanceof HTMLElement)) {
      console.warn('ImageBlot: domNode is not a valid HTMLElement in renderImage', domNode);
      return;
    }
    
    const value = (this.constructor as typeof ImageBlot).value(domNode);
    const imageValue: ImageBlotValue = typeof value === 'string' 
      ? { src: value, height: '400px' }
      : value;
    
    // 获取 Quill 实例（用于检查是否可编辑）
    const quill = getQuillInstanceFromNode(domNode);
    const editable = quill ? (quill.root as HTMLElement).contentEditable !== 'false' : false;
    
    // 创建 React 元素
    const imageElement = React.createElement('div', {
      style: {
        width: '100%',
        height: '100%',
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      },
      children: [
        React.createElement('img', {
          key: 'img',
          src: imageValue.src,
          alt: imageValue.alt || '',
          style: {
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
          },
        }),
        editable && React.createElement('div', {
          key: 'resize-handle',
          onMouseDown: (e: React.MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            
            const startY = e.clientY;
            const startHeight = parseInt(imageValue.height?.replace('px', '') || '400');
            let rafId: number | null = null;
            
            const handleMouseMove = (e: MouseEvent) => {
              const deltaY = e.clientY - startY;
              const newHeight = Math.max(100, Math.min(2000, startHeight + deltaY));
              const newHeightStr = `${newHeight}px`;
              
              // 更新 DOM
              domNode.setAttribute('data-image-height', newHeightStr);
              domNode.style.height = newHeightStr;
              domNode.style.minHeight = newHeightStr;
              
              if (rafId !== null) {
                cancelAnimationFrame(rafId);
              }
              rafId = requestAnimationFrame(() => {
                // 重新渲染以更新图片显示
                this.renderImage();
                rafId = null;
              });
            };
            
            const handleMouseUp = () => {
              document.removeEventListener('mousemove', handleMouseMove);
              document.removeEventListener('mouseup', handleMouseUp);
              document.body.style.cursor = '';
              document.body.style.userSelect = '';
              
              if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
              }
              
              // 通知 Quill 内容已更改
              if (quill && typeof (quill as any).update === 'function') {
                (quill as any).update('user');
              }
            };
            
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            document.body.style.cursor = 'row-resize';
            document.body.style.userSelect = 'none';
          },
          style: {
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: '8px',
            cursor: 'row-resize',
            backgroundColor: 'transparent',
            transition: 'background-color 0.2s',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 200,
          },
          onMouseEnter: (e: React.MouseEvent<HTMLDivElement>) => {
            e.currentTarget.style.backgroundColor = '#e5e7eb';
          },
          onMouseLeave: (e: React.MouseEvent<HTMLDivElement>) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          },
          children: React.createElement('div', {
            style: {
              width: '40px',
              height: '3px',
              backgroundColor: '#9ca3af',
              borderRadius: '2px',
            },
          }),
        }),
      ].filter(Boolean),
    });
    
    // 如果 root 已存在，直接更新；否则创建新的 root
    if (this.reactRoot) {
      this.reactRoot.render(imageElement);
    } else {
      this.reactRoot = createRoot(domNode);
      this.reactRoot.render(imageElement);
    }
  }

  detach() {
    // 清理 React root
    if (this.reactRoot) {
      const rootToUnmount = this.reactRoot;
      this.reactRoot = null;
      setTimeout(() => {
        try {
          rootToUnmount.unmount();
        } catch (error) {
          console.warn('ImageBlot: Error unmounting React root', error);
        }
      });
    }
    super.detach();
  }

  // 静态方法：注册 ImageBlot
  static register(QuillClass?: typeof Quill, quillInstance?: Quill) {
    // 检查是否已经注册过，避免重复注册导致无限递归
    if (ImageBlot.isRegistered) {
      return;
    }

    // 在调用 Quill.register 之前就设置标志，防止 Quill.register 内部调用 register 时导致递归
    ImageBlot.isRegistered = true;

    try {
      // 直接注册 Blot 类，Quill 会根据 static blotName 自动识别
      Quill.register(ImageBlot, true);
    } catch (e: any) {
      // 如果注册失败，重置标志
      ImageBlot.isRegistered = false;
      // 如果已经注册过，忽略错误并重新设置标志
      if (e?.message && (e.message.includes('already registered') || e.message.includes('Cannot overwrite'))) {
        ImageBlot.isRegistered = true;
        return;
      }
      console.log('ImageBlot registration failed:', e);
    }
  }
}

