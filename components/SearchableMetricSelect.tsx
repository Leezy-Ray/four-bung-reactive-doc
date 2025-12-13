'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';

interface Metric {
  id: number;
  metric_name: string;
}

interface SearchableMetricSelectProps {
  metrics: Metric[];
  value: string | string[]; // metricId as string or array of strings for multiple mode
  onChange: (metricId: string | string[]) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  onStopPropagation?: boolean; // 是否阻止事件冒泡（用于在 Quill 编辑器中使用）
  multiple?: boolean; // 是否启用多选模式
}

export default function SearchableMetricSelect({
  metrics,
  value,
  onChange,
  placeholder = '搜索指标...',
  className = '',
  style = {},
  onStopPropagation = false,
  multiple = false,
}: SearchableMetricSelectProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const isSelectingRef = useRef(false);
  
  // 获取选中的指标ID数组
  const selectedIds = useMemo(() => {
    if (multiple) {
      return Array.isArray(value) ? value : [];
    }
    return value ? [value as string] : [];
  }, [value, multiple]) as string[];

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

  // 获取当前选中的指标名称（单选模式）
  const selectedMetricName = useMemo(() => {
    if (multiple) return '';
    if (!value) return '';
    const metric = metrics.find(m => m.id.toString() === value);
    return metric?.metric_name || '';
  }, [metrics, value, multiple]);

  // 获取已选中的指标对象
  const selectedMetrics = useMemo(() => {
    return metrics.filter(m => selectedIds.includes(m.id.toString()));
  }, [metrics, selectedIds]);

  // 当有匹配结果时，如果当前选中的指标不在过滤结果中，自动选择第一个匹配的指标（仅单选模式）
  useEffect(() => {
    if (multiple) return;
    if (filteredMetrics.length > 0 && searchQuery.trim()) {
      const isCurrentMetricInFiltered = filteredMetrics.some(
        m => m.id.toString() === value
      );
      
      // 如果当前没有选中指标，或者当前选中的指标不在过滤结果中，则自动选择第一个
      if (!value || !isCurrentMetricInFiltered) {
        onChange(filteredMetrics[0].id.toString());
      }
    }
  }, [filteredMetrics, searchQuery, value, onChange, multiple]);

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

  // 处理全选
  const handleSelectAll = () => {
    if (!multiple) return;
    const allFilteredIds = filteredMetrics.map(m => m.id.toString());
    const allSelected = allFilteredIds.every(id => selectedIds.includes(id));
    
    if (allSelected) {
      // 如果全部已选中，则取消选中所有过滤结果中的项
      const newSelectedIds = selectedIds.filter(id => !allFilteredIds.includes(id));
      onChange(newSelectedIds as string[]);
    } else {
      // 否则选中所有过滤结果中的项（合并到已选中的项中）
      const newSelectedIds = [...new Set([...selectedIds, ...allFilteredIds])];
      onChange(newSelectedIds as string[]);
    }
  };

  const handleSelect = (metricId: string) => {
    console.log('[SearchableMetricSelect] handleSelect called with:', metricId);
    if (multiple) {
      // 多选模式：切换选中状态
      const newSelectedIds = selectedIds.includes(metricId)
        ? selectedIds.filter(id => id !== metricId)
        : [...selectedIds, metricId];
      onChange(newSelectedIds as string[]);
      // 多选模式下不关闭下拉框，不清空搜索
    } else {
      // 单选模式：直接选择并关闭
      onChange(metricId as string);
      setSearchQuery('');
      setIsSearching(false);
      // 延迟关闭下拉框，确保点击事件能正确执行
      setTimeout(() => {
        setIsDropdownOpen(false);
      }, 0);
    }
  };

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
          if (metricId === 'select-all') {
            // 全选按钮
            setTimeout(() => {
              handleSelectAll();
              isSelectingRef.current = false;
            }, 0);
          } else {
            console.log('[SearchableMetricSelect] handleMouseDown - calling onChange with:', metricId);
            // 使用 setTimeout 确保在事件处理完成后执行
            setTimeout(() => {
              handleSelect(metricId);
              // 单选模式下才关闭下拉框和清空搜索
              if (!multiple) {
                setSearchQuery('');
                setIsSearching(false);
                setIsDropdownOpen(false);
              }
              // 重置标志
              isSelectingRef.current = false;
            }, 0);
          }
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
  }, [isDropdownOpen, onStopPropagation, onChange, multiple, selectedIds, filteredMetrics]);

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


  // 处理删除单个选中项
  const handleRemoveSelected = (metricId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (multiple) {
      const newSelectedIds = selectedIds.filter(id => id !== metricId);
      onChange(newSelectedIds as string[]);
    }
  };

  return (
    <div style={{ position: 'relative', zIndex: onStopPropagation ? 10000 : 'auto', ...style }} className={className}>
      {/* 搜索输入框 */}
      <div style={{ position: 'relative', zIndex: onStopPropagation ? 10000 : 'auto' }}>
        {/* 多选模式：显示标签 */}
        {multiple ? (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '4px',
              padding: '6px 8px 6px 32px',
              border: '1px solid #d1d5db',
              borderRadius: '4px',
              minHeight: '32px',
              maxHeight: '120px',
              overflowY: 'auto',
              backgroundColor: 'white',
              alignItems: 'center',
              cursor: 'text',
              position: 'relative',
            }}
            onClick={(e) => {
              stopPropagation(e);
              if (searchInputRef.current) {
                searchInputRef.current.focus();
              }
              setIsSearching(true);
              setIsDropdownOpen(true);
            }}
            onMouseDown={handleMouseDown}
          >
            {selectedMetrics.map((metric) => (
              <span
                key={metric.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '2px 6px',
                  backgroundColor: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: '4px',
                  fontSize: '12px',
                  color: '#2563eb',
                  gap: '4px',
                }}
              >
                {metric.metric_name}
                <button
                  type="button"
                  onClick={(e) => handleRemoveSelected(metric.id.toString(), e)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#2563eb',
                    fontSize: '14px',
                    padding: 0,
                    margin: 0,
                    lineHeight: 1,
                    display: 'flex',
                    alignItems: 'center',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#1e40af';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = '#2563eb';
                  }}
                >
                  ×
                </button>
              </span>
            ))}
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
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
              }}
              onKeyDown={stopPropagation}
              onKeyUp={stopPropagation}
              onKeyPress={stopPropagation}
              onInput={stopPropagation}
              onMouseDown={handleMouseDown}
              placeholder={selectedMetrics.length === 0 ? placeholder : ''}
              style={{
                flex: 1,
                minWidth: '120px',
                border: 'none',
                outline: 'none',
                fontSize: '14px',
                padding: '0',
                backgroundColor: 'transparent',
              }}
            />
          </div>
        ) : null}
        
        {/* 单选模式：普通输入框 */}
        {!multiple && (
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
        )}
        
        {/* 搜索图标（单选和多选模式都显示，位置统一） */}
        <span
          style={{
            position: 'absolute',
            left: '8px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: '#9ca3af',
            fontSize: '14px',
            pointerEvents: 'none',
            zIndex: 1,
          }}
        >
          🔍
        </span>
        
        {/* 下拉箭头（仅在单选模式显示） */}
        {!multiple && (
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
        )}
        
        {/* 清除搜索按钮（仅在搜索时显示） */}
        {isSearching && searchQuery && !multiple && (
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
            maxHeight: '300px',
            overflowY: 'auto',
            overflowX: 'hidden',
            zIndex: onStopPropagation ? 10001 : 1001,
          }}
        >
          {filteredMetrics.length > 0 ? (
            <>
              {/* 全选按钮（仅多选模式） */}
              {multiple && (
                <div
                  data-metric-option
                  data-metric-id="select-all"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      (e.nativeEvent as any).stopImmediatePropagation?.();
                    }
                    handleSelectAll();
                  }}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    if (e.nativeEvent) {
                      (e.nativeEvent as any).stopImmediatePropagation?.();
                    }
                  }}
                  style={{
                    padding: '8px 12px',
                    cursor: 'pointer',
                    backgroundColor: 'transparent',
                    color: '#374151',
                    fontSize: '14px',
                    borderBottom: '1px solid #e5e7eb',
                    fontWeight: 500,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  {filteredMetrics.every(m => selectedIds.includes(m.id.toString())) ? '取消全选' : '全选'}
                </div>
              )}
              
              {/* 指标列表 */}
              {filteredMetrics.map((metric) => {
                const isSelected = selectedIds.includes(metric.id.toString());
                return (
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
                      backgroundColor: isSelected ? '#eff6ff' : 'transparent',
                      color: isSelected ? '#2563eb' : '#374151',
                      fontSize: '14px',
                      borderBottom: '1px solid #f3f4f6',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) {
                        e.currentTarget.style.backgroundColor = '#f9fafb';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) {
                        e.currentTarget.style.backgroundColor = 'transparent';
                      }
                    }}
                  >
                    {multiple && (
                      <span style={{ fontSize: '12px' }}>
                        {isSelected ? '✓' : ''}
                      </span>
                    )}
                    {metric.metric_name}
                  </div>
                );
              })}
            </>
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

