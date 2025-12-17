'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useDebounce } from 'use-debounce';
import type { TocItem } from '@/types/editor';

interface SearchResult {
  id: number;
  title: string | null;
  searchText: string | null; // 文档的纯文本内容，用于提取片段
  createdAt: Date;
  updatedAt: Date;
  isPublic: boolean;
  permission: string;
  relevance: number;
  matchedChartMetricIds?: number[] | null; // 匹配的图表 metricId 列表
}

interface DocumentSearchDialogProps {
  open: boolean;
  onClose: () => void;
  onSelectDocument: (documentId: number, isPublic: boolean, metricId?: number) => void;
}

export function DocumentSearchDialog({
  open,
  onClose,
  onSelectDocument,
}: DocumentSearchDialogProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery] = useDebounce(query, 200); // 200ms 防抖
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // 搜索函数
  const performSearch = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults([]);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        `/api/search?q=${encodeURIComponent(searchQuery)}&limit=100`
      );
      const result = await response.json();

      if (result.success) {
        setResults(result.data.results || []);
      } else {
        console.error('Search failed:', result.error);
        setResults([]);
      }
    } catch (error) {
      console.error('Error searching documents:', error);
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);


  useEffect(() => {
    if (debouncedQuery.trim()) {
      performSearch(debouncedQuery);
    } else {
      setResults([]);
    }
  }, [debouncedQuery, performSearch]);

  // 当对话框打开时，聚焦输入框
  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  // 处理文档选择
  const handleSelectDocument = async (result: SearchResult) => {
    // 如果有匹配的图表，传递第一个 metricId（用于定位）
    const metricId = result.matchedChartMetricIds && result.matchedChartMetricIds.length > 0
      ? result.matchedChartMetricIds[0]
      : undefined;
    onSelectDocument(result.id, result.isPublic, metricId);
    onClose();
    setQuery('');
    setResults([]);
  };

  // 提取包含关键词的文本片段
  const extractSnippet = (text: string | null, keywords: string, maxLength: number = 150): string => {
    if (!text) return '';
    
    // 将关键词按空格、下划线、中划线分割
    const keywordParts = keywords
      .split(/[\s_\-]+/)
      .filter(part => part.trim().length > 0)
      .map(part => part.trim());
    
    if (keywordParts.length === 0) return text.substring(0, maxLength);
    
    // 查找第一个关键词的位置（不区分大小写）
    let firstIndex = -1;
    let matchedKeyword = '';
    
    for (const keyword of keywordParts) {
      const index = text.toLowerCase().indexOf(keyword.toLowerCase());
      if (index !== -1 && (firstIndex === -1 || index < firstIndex)) {
        firstIndex = index;
        matchedKeyword = keyword;
      }
    }
    
    if (firstIndex === -1) {
      // 如果没找到关键词，返回开头
      return text.substring(0, maxLength);
    }
    
    // 计算片段的起始和结束位置
    const start = Math.max(0, firstIndex - 30);
    const end = Math.min(text.length, firstIndex + matchedKeyword.length + maxLength);
    
    let snippet = text.substring(start, end);
    
    // 如果不在开头，添加省略号
    if (start > 0) {
      snippet = '...' + snippet;
    }
    
    // 如果不在结尾，添加省略号
    if (end < text.length) {
      snippet = snippet + '...';
    }
    
    return snippet;
  };

  // 高亮关键词
  const highlightKeywords = (text: string, keywords: string): React.ReactNode => {
    if (!text) return null;
    
    // 将关键词按空格、下划线、中划线分割
    const keywordParts = keywords
      .split(/[\s_\-]+/)
      .filter(part => part.trim().length > 0)
      .map(part => part.trim());
    
    if (keywordParts.length === 0) return <span>{text}</span>;
    
    // 创建正则表达式，匹配所有关键词（不区分大小写）
    const regex = new RegExp(`(${keywordParts.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match;
    let keyIndex = 0;
    
    while ((match = regex.exec(text)) !== null) {
      // 添加匹配前的文本
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }
      
      // 添加高亮的匹配文本
      parts.push(
        <span key={keyIndex++} className="text-red-600 font-semibold">
          {match[0]}
        </span>
      );
      
      lastIndex = regex.lastIndex;
    }
    
    // 添加剩余的文本
    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }
    
    return <>{parts}</>;
  };

  // 处理键盘事件
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0  bg-opacity-50 flex items-center justify-center z-50"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 搜索框 */}
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center space-x-2">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-gray-400"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索文档..."
              className="flex-1 px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={onClose}
              className="px-4 py-2 text-gray-600 hover:text-gray-800"
            >
              取消
            </button>
          </div>
        </div>

        {/* 搜索结果 */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="text-center py-8 text-gray-500">搜索中...</div>
          ) : results.length === 0 ? (
            query.trim() ? (
              <div className="text-center py-8 text-gray-500">未找到匹配的文档</div>
            ) : (
              <div className="text-center py-8 text-gray-400">输入关键词开始搜索</div>
            )
          ) : (
            <div className="space-y-2">
              {results.map((result) => {
                const snippet = extractSnippet(result.searchText, query);
                return (
                  <div
                    key={`${result.isPublic ? 'public' : 'private'}-${result.id}`}
                    onClick={() => handleSelectDocument(result)}
                    className="p-4 border border-gray-200 rounded-md hover:bg-gray-50 cursor-pointer transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      {/* 文档图标 */}
                      <div className="shrink-0 mt-1">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-gray-400"
                        >
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                          <polyline points="14 2 14 8 20 8"></polyline>
                          <line x1="16" y1="13" x2="8" y2="13"></line>
                          <line x1="16" y1="17" x2="8" y2="17"></line>
                          <polyline points="10 9 9 9 8 9"></polyline>
                        </svg>
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        {/* 文档标题 */}
                        <h3 className="font-semibold text-lg text-gray-900 mb-2">
                          {result.title || '无标题'}
                        </h3>
                        
                        {/* 文本片段（带关键词高亮） */}
                        {snippet && (
                          <div className="text-sm text-gray-600 mb-2 line-clamp-2">
                            {highlightKeywords(snippet, query)}
                          </div>
                        )}
                        
                        {/* 匹配的图表信息 */}
                        {result.matchedChartMetricIds && result.matchedChartMetricIds.length > 0 && (
                          <div className="text-xs text-blue-600 mb-2">
                            📊 匹配到 {result.matchedChartMetricIds.length} 个图表
                          </div>
                        )}
                        
                        {/* 元信息 */}
                        <div className="flex items-center space-x-4 text-xs text-gray-500">
                          <span>
                            {result.isPublic ? '公共文档' : '私有文档'}
                          </span>
                          <span>
                            {result.permission === 'edit' ? '编辑权限' : '查看权限'}
                          </span>
                          <span>
                            更新于: {new Date(result.updatedAt).toLocaleDateString('zh-CN')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

