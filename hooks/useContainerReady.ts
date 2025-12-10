/**
 * 容器准备检查 Hook
 * 
 * 检查容器是否准备好（有有效的尺寸）
 * ECharts 需要容器有明确的尺寸才能正确渲染
 */

import { useState, useLayoutEffect, useRef, useCallback } from 'react';

interface UseContainerReadyParams {
  chartData: Record<string, any> | null;
  onHeightUpdate?: (height: string) => void;
}

export function useContainerReady({ chartData, onHeightUpdate }: UseContainerReadyParams) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const innerContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerReady, setContainerReady] = useState(false);

  /**
   * 检查容器是否准备好（有有效的尺寸）
   */
  const checkContainerReady = useCallback(() => {
    if (containerReady) {
      return true;
    }
    
    if (!containerRef.current || !innerContainerRef.current) {
      return false;
    }
    
    const outerHeight = containerRef.current.clientHeight || 0;
    const outerWidth = containerRef.current.clientWidth || 0;
    const innerHeight = innerContainerRef.current.clientHeight || 0;
    const innerWidth = innerContainerRef.current.clientWidth || 0;
    
    const isInMultiColumn = !onHeightUpdate;
    const hasValidSize = isInMultiColumn
      ? (outerWidth > 0 && innerWidth > 0 && (outerHeight > 0 || innerHeight > 0))
      : (outerHeight > 0 && outerWidth > 0 && innerHeight > 0 && innerWidth > 0);
    
    if (hasValidSize) {
      setContainerReady(true);
      return true;
    }
    
    return false;
  }, [containerReady, onHeightUpdate]);

  useLayoutEffect(() => {
    if (!chartData) {
      setContainerReady(false);
      return;
    }
    
    if (containerReady) {
      return;
    }
    
    let intervalId: NodeJS.Timeout | null = null;
    let rafId: number | null = null;
    
    rafId = requestAnimationFrame(() => {
      rafId = null;
      
      const isReady = checkContainerReady();
      
      if (!isReady) {
        let checkCount = 0;
        const maxChecks = 20;
        intervalId = setInterval(() => {
          checkCount++;
          
          if (containerRef.current && innerContainerRef.current) {
            const outerHeight = containerRef.current.clientHeight || 0;
            const outerWidth = containerRef.current.clientWidth || 0;
            const innerHeight = innerContainerRef.current.clientHeight || 0;
            const innerWidth = innerContainerRef.current.clientWidth || 0;
            const isInMultiColumn = !onHeightUpdate;
            const hasValidSize = isInMultiColumn
              ? (outerWidth > 0 && innerWidth > 0 && (outerHeight > 0 || innerHeight > 0))
              : (outerHeight > 0 && outerWidth > 0 && innerHeight > 0 && innerWidth > 0);
            
            if (hasValidSize) {
              setContainerReady(true);
              clearInterval(intervalId!);
              intervalId = null;
              return;
            }
          }
          
          if (checkCount >= maxChecks) {
            setContainerReady(true);
            clearInterval(intervalId!);
            intervalId = null;
          }
        }, 50);
      }
    });
    
    if (!containerRef.current || !innerContainerRef.current) {
      return () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
        }
        if (intervalId) {
          clearInterval(intervalId);
        }
      };
    }
    
    const resizeObserver = new ResizeObserver(() => {
      checkContainerReady();
    });
    
    resizeObserver.observe(containerRef.current);
    resizeObserver.observe(innerContainerRef.current);
    
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      if (intervalId) {
        clearInterval(intervalId);
      }
      resizeObserver.disconnect();
    };
  }, [chartData, checkContainerReady, containerReady, onHeightUpdate]);

  return {
    containerRef,
    innerContainerRef,
    containerReady,
    checkContainerReady,
  };
}

