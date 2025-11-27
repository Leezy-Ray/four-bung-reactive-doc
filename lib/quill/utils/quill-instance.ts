// Quill 实例管理工具
// 用于在 Blot 中获取 Quill 实例，避免通过 DOM 查找
import Quill from 'quill';

// 全局 WeakMap：存储 DOM 节点到 Quill 实例的映射（保留用于向后兼容）
const quillInstanceMap = new WeakMap<HTMLElement, Quill>();

// 全局 Quill 实例存储（单例模式，因为一个页面只有一个 Quill 实例）
let globalQuillInstance: Quill | null = null;

/**
 * 注册全局 Quill 实例
 * 在 QuillEditor 中创建 Quill 实例后调用
 * @param quillInstance Quill 实例
 */
export function registerQuillInstance(containerElement: HTMLElement, quillInstance: Quill) {
  // 同时保存到 WeakMap（向后兼容）和全局变量
  quillInstanceMap.set(containerElement, quillInstance);
  globalQuillInstance = quillInstance;
}

/**
 * 获取全局 Quill 实例
 * 在 Blot 中直接使用，无需通过 DOM 查找
 * @returns Quill 实例，如果未找到则返回 null
 */
export function getGlobalQuillInstance(): Quill | null {
  return globalQuillInstance;
}

/**
 * 清除全局 Quill 实例
 * 在 Quill 实例销毁时调用
 */
export function clearGlobalQuillInstance() {
  globalQuillInstance = null;
}

// /**
//  * 从 DOM 节点获取 Quill 实例（保留用于向后兼容）
//  * @deprecated 优先使用 getGlobalQuillInstance()
//  */
// export function getQuillInstanceFromNode(domNode: HTMLElement): Quill | null {
//   // 优先使用全局实例
//   if (globalQuillInstance) {
//     return globalQuillInstance;
//   }
  
//   // 查找 .ql-container 元素
//   const containerElement = domNode.closest('.ql-container') as HTMLElement;
//   if (!containerElement) {
//     return null;
//   }
  
//   // 从 WeakMap 中获取
//   const instance = quillInstanceMap.get(containerElement);
//   if (instance) {
//     return instance;
//   }
  
//   // 尝试通过 Quill.find() 作为备用方法
//   try {
//     const found = Quill.find(containerElement);
//     if (found && 'root' in found && 'getContents' in found) {
//       const quill = found as Quill;
//       quillInstanceMap.set(containerElement, quill);
//       return quill;
//     }
//   } catch (e) {
//     console.warn('getQuillInstanceFromNode: Failed to find Quill via Quill.find()', e);
//   }
  
//   return null;
// }

