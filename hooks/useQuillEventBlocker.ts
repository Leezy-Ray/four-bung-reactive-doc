/**
 * Quill 事件阻止 Hook
 * 
 * 阻止 Quill 编辑器处理输入框的键盘和输入事件
 */

import { useEffect } from 'react';

interface UseQuillEventBlockerParams {
  minInputRef: React.RefObject<HTMLInputElement | null>;
  maxInputRef: React.RefObject<HTMLInputElement | null>;
  yearInputRef: React.RefObject<HTMLInputElement | null>;
}

export function useQuillEventBlocker({
  minInputRef,
  maxInputRef,
  yearInputRef,
}: UseQuillEventBlockerParams) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInInput = 
        target.tagName === 'INPUT' || 
        target.tagName === 'TEXTAREA' ||
        (target.tagName === 'INPUT' && target.closest('.fixed') !== null) ||
        (target.tagName === 'INPUT' && target.closest('.mb-4.p-4.bg-gray-50') !== null) ||
        target === minInputRef.current ||
        target === maxInputRef.current ||
        target === yearInputRef.current;
      
      if (isInInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInInput = 
        target.tagName === 'INPUT' || 
        target.tagName === 'TEXTAREA' ||
        (target.tagName === 'INPUT' && target.closest('.fixed') !== null) ||
        (target.tagName === 'INPUT' && target.closest('.mb-4.p-4.bg-gray-50') !== null) ||
        target === minInputRef.current ||
        target === maxInputRef.current ||
        target === yearInputRef.current;
      
      if (isInInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    const handleInput = (e: Event) => {
      const target = e.target as HTMLElement;
      const isInInput = 
        target.tagName === 'INPUT' || 
        target.tagName === 'TEXTAREA' ||
        (target.tagName === 'INPUT' && target.closest('.fixed') !== null) ||
        (target.tagName === 'INPUT' && target.closest('.mb-4.p-4.bg-gray-50') !== null) ||
        target === minInputRef.current ||
        target === maxInputRef.current ||
        target === yearInputRef.current;
      
      if (isInInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('input', handleInput, true);

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('input', handleInput, true);
    };
  }, [minInputRef, maxInputRef, yearInputRef]);
}

