'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';

interface Metric {
  id: number;
  metric_name: string;
}

interface SearchableMetricSelectProps {
  metrics: Metric[];
  value: string; // metricId as string
  onChange: (metricId: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  onStopPropagation?: boolean; // 是否阻止事件冒泡（用于在 Quill 编辑器中使用）
}

export default function SearchableMetricSelect({
  metrics,
  value,
  onChange,
  placeholder = '搜索指标...',
  className = '',
  style = {},
  onStopPropagation = false,
}: SearchableMetricSelectProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const isSelectingRef = useRef(false);

  // 根据搜索关键词过滤指标
  const filteredMetrics = useMemo(() => {
    if (!searchQuery.trim()) {
      return metrics;
    }
    // 将搜索关键词拆分成多个部分（按空格、下划线、中划线等分隔符）
    const queryParts = searchQuery
      .toLowerCase()
      .trim()
      .split(/[\s_\-]+/)
      .filter(part => part.length > 0);
    
    if (queryParts.length === 0) {
      return metrics;
    }
    
    // 检查指标名称是否包含所有搜索部分（不要求连续）
    return metrics.filter(metric => {
      const metricNameLower = metric.metric_name.toLowerCase();
      return queryParts.every(part => metricNameLower.includes(part));
    });
  }, [metrics, searchQuery]);

  // 获取当前选中的指标名称
  const selectedMetricName = useMemo(() => {
    if (!value) return '';
    const metric = metrics.find(m => m.id.toString() === value);
    return metric?.metric_name || '';
  }, [metrics, value]);

  // 当有匹配结果时，如果当前选中的指标不在过滤结果中，自动选择第一个匹配的指标
  useEffect(() => {
    if (filteredMetrics.length > 0 && searchQuery.trim()) {
      const isCurrentMetricInFiltered = filteredMetrics.some(
        m => m.id.toString() === value
      );
      
      // 如果当前没有选中指标，或者当前选中的指标不在过滤结果中，则自动选择第一个
      if (!value || !isCurrentMetricInFiltered) {
        onChange(filteredMetrics[0].id.toString());
      }
    }
  }, [filteredMetrics, searchQuery, value, onChange]);

  // 在 Quill 编辑器中使用时，添加原生事件监听器确保输入框能正常工作
  useEffect(() => {
    if (!onStopPropagation || !searchInputRef.current) return;

    const input = searchInputRef.current;

    // 使用捕获阶段来确保在 Quill 之前处理事件
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      // 只阻止输入框本身的事件，不阻止下拉框选项的事件
      // 检查目标是否是下拉框或其子元素
      if (dropdownRef.current && dropdownRef.current.contains(target)) {
        return; // 不阻止下拉框的事件
      }
      if (target === input) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleFocus = (e: FocusEvent) => {
      if (e.target === input) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleInput = (e: Event) => {
      if (e.target === input) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // 只阻止输入框的键盘事件，不阻止下拉框选项的键盘事件
      if (e.target === input) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('focus', handleFocus, true);
    document.addEventListener('input', handleInput, true);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('focus', handleFocus, true);
      document.removeEventListener('input', handleInput, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [onStopPropagation]);

  // 为下拉框选项添加原生事件监听器（在 Quill 环境中使用）
  useEffect(() => {
    if (!isDropdownOpen || !onStopPropagation || !dropdownRef.current) return;

    const dropdown = dropdownRef.current;
    
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      console.log('[SearchableMetricSelect] handleMouseDown', { target, tagName: target?.tagName });
      // 检查是否点击了下拉框选项
      const optionElement = target.closest('[data-metric-option]');
      console.log('[SearchableMetricSelect] handleMouseDown optionElement', optionElement);
      if (optionElement) {
        console.log('[SearchableMetricSelect] handleMouseDown - stopping propagation and handling selection');
        // 标记正在处理选择
        isSelectingRef.current = true;
        // 阻止事件传播，防止 Quill 拦截
        e.stopPropagation();
        e.stopImmediatePropagation();
        // 直接在这里处理选择逻辑，不等待 click 事件
        const metricId = optionElement.getAttribute('data-metric-id');
        console.log('[SearchableMetricSelect] handleMouseDown - metricId:', metricId);
        if (metricId) {
          console.log('[SearchableMetricSelect] handleMouseDown - calling onChange with:', metricId);
          // 使用 setTimeout 确保在事件处理完成后执行
          setTimeout(() => {
            onChange(metricId);
            setSearchQuery('');
            setIsSearching(false);
            setIsDropdownOpen(false);
            // 重置标志
            isSelectingRef.current = false;
          }, 0);
        } else {
          isSelectingRef.current = false;
        }
        // 不调用 preventDefault，让浏览器正常处理事件
      }
    };

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      console.log('[SearchableMetricSelect] handleClick (native)', { target, tagName: target?.tagName });
      // 检查是否点击了下拉框选项
      const optionElement = target.closest('[data-metric-option]');
      console.log('[SearchableMetricSelect] handleClick optionElement', optionElement);
      if (optionElement) {
        // 如果已经在 mousedown 中处理了，这里就不需要再处理
        // 但还是要阻止事件传播
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    // 在捕获阶段添加事件监听器，确保在 Quill 之前处理
    dropdown.addEventListener('mousedown', handleMouseDown, true);
    dropdown.addEventListener('click', handleClick, true);
    
    return () => {
      dropdown.removeEventListener('mousedown', handleMouseDown, true);
      dropdown.removeEventListener('click', handleClick, true);
    };
  }, [isDropdownOpen, onStopPropagation, onChange]);

  // 点击外部关闭下拉框
  useEffect(() => {
    if (!isDropdownOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      // 如果正在处理选择，不关闭下拉框
      if (isSelectingRef.current) {
        console.log('[SearchableMetricSelect] handleClickOutside - is selecting, not closing');
        return;
      }
      const target = event.target as Node;
      const isInDropdown = dropdownRef.current?.contains(target);
      const isInInput = searchInputRef.current?.contains(target);
      // 检查是否是下拉框选项
      const isDropdownOption = (target as HTMLElement)?.closest?.('[data-metric-option]');
      console.log('[SearchableMetricSelect] handleClickOutside', { 
        target, 
        isInDropdown, 
        isInInput,
        isDropdownOption,
        hasDropdown: !!dropdownRef.current,
        hasInput: !!searchInputRef.current
      });
      // 如果是下拉框选项，不关闭下拉框
      if (isDropdownOption) {
        console.log('[SearchableMetricSelect] handleClickOutside - is dropdown option, not closing');
        return;
      }
      if (
        dropdownRef.current &&
        !isInDropdown &&
        searchInputRef.current &&
        !isInInput
      ) {
        console.log('[SearchableMetricSelect] handleClickOutside - closing dropdown');
        setIsDropdownOpen(false);
      }
    };

    // 使用 mousedown 事件，在捕获阶段处理，但延迟执行以确保选项的点击先处理
    const timeoutId = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside, true);
    }, 10);
    
    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener('mousedown', handleClickOutside, true);
    };
  }, [isDropdownOpen]);

  // 阻止事件冒泡的处理函数
  const stopPropagation = (e: React.SyntheticEvent) => {
    if (onStopPropagation) {
      e.stopPropagation();
      if (e.nativeEvent) {
        (e.nativeEvent as any).stopImmediatePropagation?.();
      }
    }
  };

  // 处理 onMouseDown，确保输入框能获得焦点
  const handleMouseDown = (e: React.MouseEvent<HTMLInputElement>) => {
    if (onStopPropagation) {
      e.stopPropagation();
      if (e.nativeEvent) {
        (e.nativeEvent as any).stopImmediatePropagation?.();
      }
    }
    // 不要阻止默认行为，让输入框正常获得焦点
    // 使用 setTimeout 确保在事件处理完成后才设置焦点
    if (searchInputRef.current) {
      setTimeout(() => {
        if (searchInputRef.current && document.activeElement !== searchInputRef.current) {
          searchInputRef.current.focus();
        }
      }, 0);
    }
  };

  const handleSelect = (metricId: string) => {
    console.log('[SearchableMetricSelect] handleSelect called with:', metricId);
    onChange(metricId);
    setSearchQuery('');
    setIsSearching(false);
    // 延迟关闭下拉框，确保点击事件能正确执行
    setTimeout(() => {
      setIsDropdownOpen(false);
    }, 0);
  };

  return (
    <div style={{ position: 'relative', zIndex: onStopPropagation ? 10000 : 'auto', ...style }} className={className}>
      {/* 搜索输入框 */}
      <div style={{ position: 'relative', zIndex: onStopPropagation ? 10000 : 'auto' }}>
        <input
          ref={searchInputRef}
          type="text"
          value={isSearching ? searchQuery : selectedMetricName}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setIsSearching(true);
            setIsDropdownOpen(true);
            stopPropagation(e);
          }}
          onFocus={(e) => {
            stopPropagation(e);
            setIsSearching(true);
            setIsDropdownOpen(true);
            if (!searchQuery && value) {
              setSearchQuery('');
            }
          }}
          onKeyDown={stopPropagation}
          onKeyUp={stopPropagation}
          onKeyPress={stopPropagation}
          onInput={stopPropagation}
          onClick={(e) => {
            stopPropagation(e);
            // 确保输入框获得焦点
            if (searchInputRef.current) {
              searchInputRef.current.focus();
            }
          }}
          onMouseDown={handleMouseDown}
          onBlur={(e) => {
            // 在失去焦点时，如果还在搜索状态，保持搜索状态
            stopPropagation(e);
          }}
          tabIndex={0}
          placeholder={placeholder}
          style={{
            width: '100%',
            padding: '6px 8px 6px 32px',
            paddingRight: isSearching && searchQuery ? '32px' : '32px',
            border: '1px solid #d1d5db',
            borderRadius: '4px',
            fontSize: '14px',
            boxSizing: 'border-box',
            position: 'relative',
            zIndex: onStopPropagation ? 10000 : 'auto',
            backgroundColor: 'white',
          }}
        />
        <span
          style={{
            position: 'absolute',
            left: '8px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: '#9ca3af',
            fontSize: '14px',
            pointerEvents: 'none',
          }}
        >
          🔍
        </span>
        <span
          style={{
            position: 'absolute',
            right: '8px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: '#9ca3af',
            fontSize: '12px',
            pointerEvents: 'none',
          }}
        >
          ▼
        </span>
        {isSearching && searchQuery && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setSearchQuery('');
              setIsSearching(false);
              setIsDropdownOpen(false);
            }}
            style={{
              position: 'absolute',
              right: '24px',
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: '#9ca3af',
              fontSize: '16px',
              padding: '0',
              width: '20px',
              height: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = '#374151';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = '#9ca3af';
            }}
          >
            ×
          </button>
        )}
      </div>

      {/* 下拉列表 */}
      {isDropdownOpen && (
        <div
          ref={dropdownRef}
          onClick={(e) => {
            e.stopPropagation();
            if (e.nativeEvent) {
              (e.nativeEvent as any).stopImmediatePropagation?.();
            }
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
            if (e.nativeEvent) {
              (e.nativeEvent as any).stopImmediatePropagation?.();
            }
          }}
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            marginTop: '4px',
            backgroundColor: 'white',
            border: '1px solid #d1d5db',
            borderRadius: '4px',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            maxHeight: '200px',
            overflowY: 'auto',
            zIndex: onStopPropagation ? 10001 : 1001,
          }}
        >
          {filteredMetrics.length > 0 ? (
            filteredMetrics.map((metric) => (
              <div
                key={metric.id}
                data-metric-option
                data-metric-id={metric.id.toString()}
                onClick={(e) => {
                  console.log('[SearchableMetricSelect] React onClick triggered', { metricId: metric.id, target: e.target });
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    (e.nativeEvent as any).stopImmediatePropagation?.();
                  }
                  console.log('[SearchableMetricSelect] React onClick - calling handleSelect');
                  handleSelect(metric.id.toString());
                }}
                onMouseDown={(e) => {
                  console.log('[SearchableMetricSelect] React onMouseDown triggered', { metricId: metric.id, target: e.target });
                  e.stopPropagation();
                  if (e.nativeEvent) {
                    (e.nativeEvent as any).stopImmediatePropagation?.();
                  }
                  // 阻止默认行为，但允许点击事件继续
                }}
                style={{
                  padding: '8px 12px',
                  cursor: 'pointer',
                  backgroundColor: value === metric.id.toString() ? '#eff6ff' : 'transparent',
                  color: value === metric.id.toString() ? '#2563eb' : '#374151',
                  fontSize: '14px',
                  borderBottom: '1px solid #f3f4f6',
                }}
                onMouseEnter={(e) => {
                  if (value !== metric.id.toString()) {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                  }
                }}
                onMouseLeave={(e) => {
                  if (value !== metric.id.toString()) {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }
                }}
              >
                {metric.metric_name}
              </div>
            ))
          ) : (
            <div
              style={{
                padding: '12px',
                textAlign: 'center',
                color: '#9ca3af',
                fontSize: '14px',
              }}
            >
              {searchQuery ? '未找到匹配的指标' : '暂无指标'}
            </div>
          )}
        </div>
      )}

      {searchQuery && filteredMetrics.length > 0 && (
        <div style={{ marginTop: '4px', fontSize: '12px', color: '#6b7280' }}>
          找到 {filteredMetrics.length} 个匹配的指标
        </div>
      )}
    </div>
  );
}

