'use client';

import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import type { TocItem } from '@/types/editor';

interface DragState {
  isDragging: boolean;
  draggedItem: TocItem | null;
  dragPosition: { x: number; y: number } | null;
  targetItem: TocItem | null;
  insertPosition: 'before' | 'inside' | 'after' | null;
}

interface DragContextType {
  dragState: DragState;
  startDrag: (item: TocItem, offset: { x: number; y: number }) => void;
  updateDragPosition: (x: number, y: number) => void;
  setTargetItem: (item: TocItem | null, position: 'before' | 'inside' | 'after' | null) => void;
  endDrag: () => void;
}

const DragContext = createContext<DragContextType | null>(null);

export function DragProvider({ children }: { children: ReactNode }) {
  const [dragState, setDragState] = useState<DragState>({
    isDragging: false,
    draggedItem: null,
    dragPosition: null,
    targetItem: null,
    insertPosition: null,
  });

  const startDrag = useCallback((item: TocItem, offset: { x: number; y: number }) => {
    setDragState({
      isDragging: true,
      draggedItem: item,
      dragPosition: null,
      targetItem: null,
      insertPosition: null,
    });
  }, []);

  const updateDragPosition = useCallback((x: number, y: number) => {
    setDragState(prev => ({
      ...prev,
      dragPosition: { x, y },
    }));
  }, []);

  const setTargetItem = useCallback((item: TocItem | null, position: 'before' | 'inside' | 'after' | null) => {
    setDragState(prev => ({
      ...prev,
      targetItem: item,
      insertPosition: position,
    }));
  }, []);

  const endDrag = useCallback(() => {
    setDragState({
      isDragging: false,
      draggedItem: null,
      dragPosition: null,
      targetItem: null,
      insertPosition: null,
    });
  }, []);

  return (
    <DragContext.Provider value={{ dragState, startDrag, updateDragPosition, setTargetItem, endDrag }}>
      {children}
    </DragContext.Provider>
  );
}

export function useDrag() {
  const context = useContext(DragContext);
  if (!context) {
    throw new Error('useDrag must be used within DragProvider');
  }
  return context;
}

