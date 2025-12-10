/**
 * 图表高度调整 Hook
 * 
 * 处理拖动调整图表高度的功能
 */

import { useState, useEffect, useRef } from 'react';

interface UseChartResizeParams {
  height: string;
  onHeightUpdate?: (height: string) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export function useChartResize({ height, onHeightUpdate, containerRef }: UseChartResizeParams) {
  const [isResizing, setIsResizing] = useState(false);
  const [localHeight, setLocalHeight] = useState<string | null>(null);
  const localHeightRef = useRef<string | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const innerContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isResizing || !containerRef.current || !onHeightUpdate) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;

      const containerRect = containerRef.current.getBoundingClientRect();
      const newHeight = e.clientY - containerRect.top;

      const minHeight = 100;
      const maxHeight = 2000;

      if (newHeight >= minHeight && newHeight <= maxHeight) {
        const newHeightStr = `${Math.round(newHeight)}px`;
        localHeightRef.current = newHeightStr;

        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
        }

        rafIdRef.current = requestAnimationFrame(() => {
          setLocalHeight(localHeightRef.current);
          rafIdRef.current = null;
        });
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      const finalHeight = localHeightRef.current;
      if (finalHeight && onHeightUpdate) {
        setLocalHeight(finalHeight);
        setTimeout(() => {
          onHeightUpdate(finalHeight);
          let checkCount = 0;
          const maxChecks = 15;
          const checkAndClear = () => {
            checkCount++;
            const outerHeight = containerRef.current?.clientHeight || 0;
            const outerWidth = containerRef.current?.clientWidth || 0;
            const innerHeight = innerContainerRef.current?.clientHeight || 0;
            const innerWidth = innerContainerRef.current?.clientWidth || 0;
            
            if (outerHeight > 0 && outerWidth > 0 && innerHeight > 0 && innerWidth > 0) {
              setTimeout(() => {
                setLocalHeight(null);
              }, 50);
            } else if (checkCount < maxChecks) {
              setTimeout(checkAndClear, 100);
            } else {
              setTimeout(() => {
                setLocalHeight(null);
              }, 50);
            }
          };
          setTimeout(checkAndClear, 100);
        }, 0);
      } else {
        setLocalHeight(null);
      }
      localHeightRef.current = null;
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isResizing, onHeightUpdate, containerRef]);

  return {
    isResizing,
    localHeight,
    setIsResizing,
    innerContainerRef,
  };
}

