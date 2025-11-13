// Quill 实例管理工具
// 用于在 Blot 中获取 Quill 实例，避免通过 DOM 查找
import Quill from 'quill';

// 全局 WeakMap：存储 DOM 节点到 Quill 实例的映射
// 这样 Blot 可以直接通过 DOM 节点获取 Quill 实例，无需通过 DOM 查找
const quillInstanceMap = new WeakMap<HTMLElement, Quill>();

/**
 * 注册 Quill 实例到全局 WeakMap
 * 在 RichTextEditorCore 中创建 Quill 实例后调用
 * @param containerElement Quill 的 .ql-container DOM 元素
 * @param quillInstance Quill 实例
 */
export function registerQuillInstance(containerElement: HTMLElement, quillInstance: Quill) {
  quillInstanceMap.set(containerElement, quillInstance);
}

/**
 * 从 DOM 节点获取 Quill 实例
 * 在 Blot 中使用，传入 Blot 的 domNode 即可获取对应的 Quill 实例
 * @param domNode Blot 的 DOM 节点（或任何在 .ql-container 内的节点）
 * @returns Quill 实例，如果未找到则返回 null
 */
export function getQuillInstanceFromNode(domNode: HTMLElement): Quill | null {
  // 查找 .ql-container 元素
  const containerElement = domNode.closest('.ql-container') as HTMLElement;
  if (!containerElement) {
    return null;
  }
  
  // 首先尝试从 WeakMap 中获取
  const instance = quillInstanceMap.get(containerElement);
  if (instance) {
    return instance;
  }
  
  // 如果 WeakMap 中没有，尝试通过 Quill.find() 作为备用方法
  // 这种情况可能发生在实例还未注册时（虽然不应该发生）
  try {
    const found = Quill.find(containerElement);
    // 检查是否是 Quill 实例（有 root 和 getContents 方法）
    if (found && 'root' in found && 'getContents' in found) {
      const quill = found as Quill;
      // 同时存储到 WeakMap 中，下次可以直接使用
      quillInstanceMap.set(containerElement, quill);
      return quill;
    }
  } catch (e) {
    console.warn('getQuillInstanceFromNode: Failed to find Quill via Quill.find()', e);
  }
  
  return null;
}

