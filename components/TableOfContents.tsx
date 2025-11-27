'use client';

import React, { useEffect, useState, useRef } from 'react';

export interface TocItem {
  id: string;
  text: string;
  level: number; // 1-6 对应 H1-H6
  element?: HTMLElement; // 对应的 DOM 元素
}

interface TableOfContentsProps {
  /** Quill 编辑器实例 */
  quillInstance: any;
  /** 是否展开 */
  isExpanded?: boolean;
  /** 切换展开/收起 */
  onToggleExpand?: () => void;
}

/**
 * 标题目录组件
 * 根据编辑器中的标题（H1-H6）自动生成目录导航
 */
export default function TableOfContents({ 
  quillInstance, 
  isExpanded: externalIsExpanded,
  onToggleExpand: externalOnToggleExpand
}: TableOfContentsProps) {
  const [tocItems, setTocItems] = useState<TocItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const observerRef = useRef<MutationObserver | null>(null);
  const scrollTimeoutRef = useRef<number | null>(null);
  const isClickingRef = useRef<boolean>(false); // 标记是否正在执行点击滚动



  // 生成标题 ID（基于文本内容）
  const generateId = (text: string, index: number): string => {
    // 移除特殊字符，转换为小写，用连字符连接
    const id = text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
    return id || `heading-${index}`;
  };

  // 提取标题并生成目录
  const extractHeadings = (): TocItem[] => {
    if (!quillInstance) return [];

    const editorElement = quillInstance.root;
    if (!editorElement) return [];

    const headings: TocItem[] = [];
    const headingElements = editorElement.querySelectorAll('h1, h2, h3, h4, h5, h6');

    headingElements.forEach((element: HTMLElement, index: number) => {
      const tagName = element.tagName.toLowerCase();
      const level = parseInt(tagName.substring(1)); // 提取数字，如 h1 -> 1
      const text = element.textContent?.trim() || '';

      if (text) {
        // 生成唯一 ID
        let id = generateId(text, index);
        // 确保 ID 唯一
        let uniqueId = id;
        let counter = 1;
        while (headings.some(item => item.id === uniqueId)) {
          uniqueId = `${id}-${counter}`;
          counter++;
        }

        // 设置元素的 ID（如果还没有或 ID 不匹配）
        if (!element.id || element.id !== uniqueId) {
          element.id = uniqueId;
        } else {
          uniqueId = element.id;
        }

        headings.push({
          id: uniqueId,
          text,
          level,
          element,
        });
      }
    });

    return headings;
  };

  // 更新目录
  const updateToc = () => {
    const headings = extractHeadings();
    setTocItems(headings);
  };

  // 监听编辑器内容变化
  useEffect(() => {
    if (!quillInstance) return;

    // 初始提取
    updateToc();

    // 监听 Quill 的文本变化事件
    const handleTextChange = () => {
      // 延迟更新，等待 DOM 更新完成
      setTimeout(() => {
        updateToc();
      }, 100);
    };

    quillInstance.on('text-change', handleTextChange);

    // 使用 MutationObserver 监听 DOM 变化
    const editorElement = quillInstance.root;
    if (editorElement) {
      observerRef.current = new MutationObserver(() => {
        // 防抖处理
        if (scrollTimeoutRef.current) {
          clearTimeout(scrollTimeoutRef.current);
        }
        scrollTimeoutRef.current = window.setTimeout(() => {
          updateToc();
        }, 200);
      });

      observerRef.current.observe(editorElement, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    return () => {
      if (quillInstance) {
        quillInstance.off('text-change', handleTextChange);
      }
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
      if (scrollTimeoutRef.current) {
        window.clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, [quillInstance]);

  // 监听滚动，高亮当前可见的标题
  useEffect(() => {
    if (tocItems.length === 0) return;

    const handleScroll = () => {
      // 如果正在执行点击滚动，忽略滚动事件的高亮更新
      if (isClickingRef.current) {
        return;
      }

      const editorElement = quillInstance?.root;
      if (!editorElement) return;

      const scrollTop = editorElement.scrollTop || 0;
      const viewportHeight = editorElement.clientHeight;
      const threshold = 80; // 距离视口顶部的阈值

      // 获取所有标题元素的位置（相对于编辑器容器的绝对位置）
      const headingPositions = tocItems
        .map(item => {
          const element = item.element || editorElement.querySelector(`#${item.id}`);
          if (!element) return null;
          
          // 使用 getBoundingClientRect 和 scrollTop 计算绝对位置
          const rect = element.getBoundingClientRect();
          const editorRect = editorElement.getBoundingClientRect();
          const absoluteTop = scrollTop + (rect.top - editorRect.top);
          const absoluteBottom = absoluteTop + rect.height;
          
          return {
            id: item.id,
            absoluteTop,
            absoluteBottom,
            element,
          };
        })
        .filter((item): item is { id: string; absoluteTop: number; absoluteBottom: number; element: HTMLElement } => item !== null)
        .sort((a, b) => a.absoluteTop - b.absoluteTop); // 按位置排序

      if (headingPositions.length === 0) return;

      // 找到当前应该高亮的标题
      let activeHeadingId: string | null = null;
      const viewportTop = scrollTop;
      const viewportBottom = scrollTop + viewportHeight;

      // 策略1: 找到视口顶部附近（threshold范围内）的标题
      for (let i = headingPositions.length - 1; i >= 0; i--) {
        const pos = headingPositions[i];
        // 如果标题在视口顶部阈值范围内，选择它
        if (pos.absoluteTop <= viewportTop + threshold && pos.absoluteTop >= viewportTop - 50) {
          activeHeadingId = pos.id;
          break;
        }
      }

      // 策略2: 如果没找到，找视口内最接近顶部的标题
      if (!activeHeadingId) {
        for (let i = 0; i < headingPositions.length; i++) {
          const pos = headingPositions[i];
          if (pos.absoluteTop >= viewportTop && pos.absoluteTop <= viewportBottom) {
            activeHeadingId = pos.id;
            break;
          }
        }
      }

      // 策略3: 如果视口内没有标题，找最接近视口顶部的标题
      if (!activeHeadingId) {
        let closestIndex = 0;
        let closestDistance = Math.abs(headingPositions[0].absoluteTop - viewportTop);
        for (let i = 1; i < headingPositions.length; i++) {
          const distance = Math.abs(headingPositions[i].absoluteTop - viewportTop);
          if (distance < closestDistance) {
            closestDistance = distance;
            closestIndex = i;
          }
        }
        activeHeadingId = headingPositions[closestIndex].id;
      }

      setActiveId(activeHeadingId);
    };

    const editorElement = quillInstance?.root;
    if (editorElement) {
      editorElement.addEventListener('scroll', handleScroll);
      // 初始检查
      handleScroll();

      return () => {
        editorElement.removeEventListener('scroll', handleScroll);
      };
    }
  }, [tocItems, quillInstance]);

  // 点击目录项，滚动到对应标题
  const handleTocClick = (item: TocItem) => {
    const editorElement = quillInstance?.root;
    if (!editorElement) return;

    const targetElement = item.element || editorElement.querySelector(`#${item.id}`);
    if (targetElement) {
      // 标记正在执行点击滚动
      isClickingRef.current = true;
      
      // 立即设置高亮，避免延迟
      setActiveId(item.id);

      // 平滑滚动到目标元素
      targetElement.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
        inline: 'nearest',
      });

      // 临时高亮目标元素
      targetElement.style.transition = 'background-color 0.3s';
      const originalBg = targetElement.style.backgroundColor;
      targetElement.style.backgroundColor = 'rgba(59, 130, 246, 0.1)';
      setTimeout(() => {
        targetElement.style.backgroundColor = originalBg;
      }, 1000);

      // 等待平滑滚动完成后，恢复滚动监听
      // 平滑滚动通常需要 300-500ms
      setTimeout(() => {
        isClickingRef.current = false;
        // 滚动完成后，手动触发一次高亮更新，确保准确
        const scrollTop = editorElement.scrollTop || 0;
        const rect = targetElement.getBoundingClientRect();
        const editorRect = editorElement.getBoundingClientRect();
        const absoluteTop = scrollTop + (rect.top - editorRect.top);
        
        // 如果目标元素已经在视口顶部附近，确保高亮正确
        if (Math.abs(absoluteTop - scrollTop) < 50) {
          setActiveId(item.id);
        }
      }, 600); // 稍微长一点，确保滚动完成
    }
  };

  if (tocItems.length === 0) {
    return null;
  }

  return (
    <>
      {/* 展开状态的目录 */}
      {externalIsExpanded && (
        <div className="table-of-contents bg-white  w-64 flex-shrink-0 h-full transition-all duration-300">
          <div className="h-full flex flex-col">
            <div className="mb-3 sticky top-0 bg-white pb-2  px-4 pt-4 flex items-center justify-between z-10">
              <h3 className="text-sm font-semibold text-gray-700">文档目录</h3>
              <button
                onClick={externalOnToggleExpand }
                className="p-1.5 rounded hover:bg-gray-100 transition-colors flex items-center justify-center text-gray-600 hover:text-gray-900"
                title="收起目录"
                aria-label="收起目录"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>
            <nav className="space-y-1 mt-2 px-4 pb-4 overflow-y-auto flex-1">
              {tocItems.map((item) => {
                const paddingLeft = `${(item.level - 1) * 16}px`;
                const isActive = activeId === item.id;

                return (
                  <button
                    key={item.id}
                    onClick={() => handleTocClick(item)}
                    className={`block w-full text-left text-sm py-1.5 px-2 rounded transition-colors truncate ${
                      isActive
                        ? 'bg-blue-100 text-blue-700 font-medium'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                    style={{ paddingLeft }}
                    title={item.text}
                  >
                    {item.text || '未命名标题'}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}



