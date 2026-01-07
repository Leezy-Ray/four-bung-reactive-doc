/**
 * Quill 编辑器滚动位置管理 Hook
 * 负责保存和恢复编辑器的滚动位置
 */

import { useEffect, useCallback, useRef } from 'react';

interface UseQuillScrollPositionOptions {
  quillInstance: any;
  editorRef: React.RefObject<HTMLDivElement | null>;
  documentId?: number;
  quillReady: boolean;
}

export function useQuillScrollPosition({
  quillInstance,
  editorRef,
  documentId,
  quillReady,
}: UseQuillScrollPositionOptions) {
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hasRestoredScrollRef = useRef(false);
  
  // 获取滚动容器
  const getScrollContainer = useCallback((): HTMLElement | null => {
    if (!quillInstance) return null;
    
    const quill = quillInstance;
    
    // 首先尝试获取实际的滚动元素（.ql-editor 通常是可滚动的）
    if (quill.root && quill.root instanceof HTMLElement) {
      const computedStyle = window.getComputedStyle(quill.root);
      if (computedStyle.overflowY === 'auto' || computedStyle.overflowY === 'scroll') {
        return quill.root;
      }
    }
    
    // 尝试使用 Quill 实例的 container 属性
    if (quill.container && quill.container instanceof HTMLElement) {
      const computedStyle = window.getComputedStyle(quill.container);
      if (computedStyle.overflowY === 'auto' || computedStyle.overflowY === 'scroll') {
        return quill.container;
      }
    }
    
    // 尝试从 root 的父元素获取（通常是 .ql-container）
    if (quill.root && quill.root.parentElement) {
      const container = quill.root.parentElement;
      const computedStyle = window.getComputedStyle(container);
      if (computedStyle.overflowY === 'auto' || computedStyle.overflowY === 'scroll') {
        return container as HTMLElement;
      }
      if (container.classList.contains('ql-container')) {
        return container as HTMLElement;
      }
    }
    
    // 回退到选择器方式，优先查找 .ql-editor
    if (editorRef.current) {
      const editor = editorRef.current.querySelector('.ql-editor') as HTMLElement;
      if (editor) {
        const computedStyle = window.getComputedStyle(editor);
        if (computedStyle.overflowY === 'auto' || computedStyle.overflowY === 'scroll') {
          return editor;
        }
      }
      const container = editorRef.current.querySelector('.ql-container') as HTMLElement;
      if (container) return container;
    }
    
    return null;
  }, [quillInstance, editorRef]);
  
  // 保存滚动位置到 localStorage
  const saveScrollPosition = useCallback(() => {
    if (!documentId || !quillInstance) {
      return;
    }
    
    const editorContainer = getScrollContainer();
    if (!editorContainer) return;
    
    const scrollTop = editorContainer.scrollTop || 0;
    
    // 保存滚动位置，使用 documentId 作为键
    try {
      const key = `quill-scroll-${documentId}`;
      localStorage.setItem(key, scrollTop.toString());
    } catch (e) {
      // 忽略 localStorage 错误（可能是存储空间已满或隐私模式）
    }
  }, [documentId, quillInstance, getScrollContainer]);
  
  // 从 localStorage 恢复滚动位置
  const restoreScrollPosition = useCallback(() => {
    if (!documentId || !quillInstance || hasRestoredScrollRef.current) {
      return;
    }
    
    try {
      const key = `quill-scroll-${documentId}`;
      const savedScrollTop = localStorage.getItem(key);
      
      if (savedScrollTop !== null) {
        const scrollTop = parseInt(savedScrollTop, 10);
        if (!isNaN(scrollTop) && scrollTop > 0) {
          // 使用轮询方式等待容器创建
          let attempts = 0;
          const maxAttempts = 50; // 最多尝试 5 秒（50 * 100ms）
          
          const tryRestore = () => {
            attempts++;
            const editorContainer = getScrollContainer();
            
            if (editorContainer && !hasRestoredScrollRef.current) {
              // 使用 requestAnimationFrame 确保在浏览器渲染前设置滚动位置
              requestAnimationFrame(() => {
                if (editorContainer && !hasRestoredScrollRef.current) {
                  editorContainer.scrollTop = scrollTop;
                  hasRestoredScrollRef.current = true;
                  
                  // 再次使用 requestAnimationFrame 确保滚动位置被应用
                  requestAnimationFrame(() => {
                    if (editorContainer && editorContainer.scrollTop !== scrollTop) {
                      editorContainer.scrollTop = scrollTop;
                    }
                  });
                }
              });
              return;
            }
            
            if (attempts < maxAttempts && !hasRestoredScrollRef.current) {
              setTimeout(tryRestore, 100);
            } else if (!hasRestoredScrollRef.current) {
              hasRestoredScrollRef.current = true;
            }
          };
          
          // 立即尝试一次，然后开始轮询
          tryRestore();
          return;
        }
      }
    } catch (e) {
      // 忽略 localStorage 错误
    }
    
    hasRestoredScrollRef.current = true;
  }, [documentId, quillInstance, getScrollContainer]);
  
  // 监听滚动事件，保存滚动位置
  useEffect(() => {
    if (!quillReady || !documentId || !editorRef.current) return;
    
    // 使用轮询等待容器创建
    let attempts = 0;
    const maxAttempts = 100; // 最多尝试 10 秒（100 * 100ms）
    let scrollMonitor: NodeJS.Timeout | null = null;
    let handleScroll: (() => void) | null = null;
    
    const setupScrollListener = () => {
      attempts++;
      const editorContainer = getScrollContainer();
      
      if (editorContainer) {
        // 如果还没有恢复滚动位置，立即尝试恢复
        if (!hasRestoredScrollRef.current && documentId) {
          const key = `quill-scroll-${documentId}`;
          const savedScrollTop = localStorage.getItem(key);
          if (savedScrollTop) {
            const scrollTop = parseInt(savedScrollTop, 10);
            if (!isNaN(scrollTop) && scrollTop > 0) {
              // 使用多次尝试确保滚动位置被设置
              let restoreAttempts = 0;
              const maxRestoreAttempts = 20; // 最多尝试 2 秒
              
              const tryRestore = () => {
                restoreAttempts++;
                if (editorContainer && !hasRestoredScrollRef.current) {
                  const currentScrollTop = editorContainer.scrollTop;
                  editorContainer.scrollTop = scrollTop;
                  
                  // 如果成功设置，标记为已恢复
                  if (Math.abs(editorContainer.scrollTop - scrollTop) < 10) {
                    hasRestoredScrollRef.current = true;
                    return;
                  }
                }
                
                // 如果还没成功且未超过最大尝试次数，继续尝试
                if (restoreAttempts < maxRestoreAttempts && !hasRestoredScrollRef.current) {
                  setTimeout(tryRestore, 100);
                }
              };
              
              // 立即尝试，然后每 100ms 重试
              requestAnimationFrame(() => {
                tryRestore();
              });
            }
          }
        }
        
        let lastScrollTop = editorContainer.scrollTop;
        
        // 监控滚动位置变化
        scrollMonitor = setInterval(() => {
          const currentScrollTop = editorContainer.scrollTop;
          if (currentScrollTop !== lastScrollTop) {
            lastScrollTop = currentScrollTop;
          }
        }, 100);
      
        handleScroll = () => {
          const currentScrollTop = editorContainer.scrollTop;
          lastScrollTop = currentScrollTop;
          // 清除之前的定时器
          if (scrollTimeoutRef.current) {
            clearTimeout(scrollTimeoutRef.current);
          }
          
          // 使用防抖，延迟 200ms 保存滚动位置
          scrollTimeoutRef.current = setTimeout(() => {
            saveScrollPosition();
          }, 200);
        };
        
        editorContainer.addEventListener('scroll', handleScroll, { passive: true });
        return; // 容器找到，停止轮询
      }
      
      // 如果容器还没创建，继续轮询
      if (attempts < maxAttempts) {
        setTimeout(setupScrollListener, 100);
      }
    };
    
    // 开始轮询
    setupScrollListener();
    
    return () => {
      if (scrollMonitor) {
        clearInterval(scrollMonitor);
      }
      if (handleScroll) {
        const editorContainer = getScrollContainer();
        if (editorContainer) {
          editorContainer.removeEventListener('scroll', handleScroll);
        }
      }
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = null;
      }
    };
  }, [quillReady, documentId, saveScrollPosition, getScrollContainer, editorRef]);
  
  // 在编辑器内容加载完成后恢复滚动位置
  useEffect(() => {
    if (!quillReady || !documentId || !editorRef.current || hasRestoredScrollRef.current) return;
    
    // 等待内容同步完成后再恢复滚动位置
    const restoreTimeout1 = setTimeout(() => {
      restoreScrollPosition();
    }, 300);
    
    // 如果第一次恢复失败，再次尝试
    const restoreTimeout2 = setTimeout(() => {
      if (!hasRestoredScrollRef.current) {
        restoreScrollPosition();
      }
    }, 1000);
    
    return () => {
      clearTimeout(restoreTimeout1);
      clearTimeout(restoreTimeout2);
    };
  }, [quillReady, documentId, restoreScrollPosition, editorRef]);
  
  // 监听恢复后滚动位置是否被重置（内容加载可能导致）
  useEffect(() => {
    if (!quillReady || !documentId) return;
    
    const editorContainer = getScrollContainer();
    if (!editorContainer) return;
    
    const key = `quill-scroll-${documentId}`;
    const savedScrollTop = localStorage.getItem(key);
    if (!savedScrollTop) return;
    
    const expectedScrollTop = parseInt(savedScrollTop, 10);
    if (isNaN(expectedScrollTop) || expectedScrollTop <= 0) return;
    
    // 使用 MutationObserver 监听内容变化，在内容加载后立即恢复
    const observer = new MutationObserver(() => {
      const currentScrollTop = editorContainer.scrollTop;
      // 如果滚动位置被重置到接近顶部（小于 50），且保存的位置应该更大
      if (expectedScrollTop > 100 && currentScrollTop < 50 && !hasRestoredScrollRef.current) {
        requestAnimationFrame(() => {
          if (editorContainer && editorContainer.scrollTop < 50) {
            editorContainer.scrollTop = expectedScrollTop;
          }
        });
      }
    });
    
    // 观察编辑器内容的变化
    if (quillInstance?.root) {
      observer.observe(quillInstance.root, {
        childList: true,
        subtree: true,
        attributes: true,
      });
    }
    
    // 同时使用定时器检查（作为备用）
    let checkCount = 0;
    const checkScrollReset = setInterval(() => {
      checkCount++;
      const currentScrollTop = editorContainer.scrollTop;
      
      // 如果滚动位置被重置到接近顶部（小于 50），且保存的位置应该更大
      if (expectedScrollTop > 100 && currentScrollTop < 50 && !hasRestoredScrollRef.current) {
        requestAnimationFrame(() => {
          if (editorContainer && editorContainer.scrollTop < 50) {
            editorContainer.scrollTop = expectedScrollTop;
          }
        });
      }
    }, 100); // 更频繁的检查（每 100ms）
    
    // 3 秒后停止检查（内容应该已经加载完成）
    const stopCheck = setTimeout(() => {
      observer.disconnect();
      clearInterval(checkScrollReset);
    }, 3000);
    
    return () => {
      observer.disconnect();
      clearInterval(checkScrollReset);
      clearTimeout(stopCheck);
    };
  }, [quillReady, documentId, getScrollContainer, quillInstance]);
  
  // 当 documentId 变化时，重置恢复标记
  useEffect(() => {
    hasRestoredScrollRef.current = false;
  }, [documentId]);
  
  // 监听页面可见性变化，在页面隐藏前保存滚动位置
  useEffect(() => {
    if (!documentId) return;
    
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        // 页面被隐藏时（切换标签页、最小化等），立即保存滚动位置
        saveScrollPosition();
      }
    };
    
    const handleBeforeUnload = () => {
      // 页面卸载前保存滚动位置
      saveScrollPosition();
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [documentId, saveScrollPosition]);
  
  return {
    saveScrollPosition,
    restoreScrollPosition,
  };
}

