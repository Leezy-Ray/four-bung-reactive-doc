/**
 * 图表编辑功能 Hook
 * 
 * 处理图表编辑相关的状态和逻辑（Y轴范围、年份编辑等）
 */

import { useState, useEffect, useRef } from 'react';
import type { EditingField } from '@/types/chart';

interface UseChartEditingParams {
  localYAxisMin: string;
  localYAxisMax: string;
  localStartYear: string;
  localEndYear: string;
  saveConfig: (updates: {
    metricId?: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
  }) => void;
}

export function useChartEditing({
  localYAxisMin,
  localYAxisMax,
  localStartYear,
  localEndYear,
  saveConfig,
}: UseChartEditingParams) {
  const [editingField, setEditingField] = useState<EditingField>(null);
  const [editInputValue, setEditInputValue] = useState<string>('');
  const [editYAxisMin, setEditYAxisMin] = useState<string>('');
  const [editYAxisMax, setEditYAxisMax] = useState<string>('');
  const [dialogPosition, setDialogPosition] = useState({ top: 0, left: 0 });
  
  const minInputRef = useRef<HTMLInputElement | null>(null);
  const maxInputRef = useRef<HTMLInputElement | null>(null);
  const yearInputRef = useRef<HTMLInputElement | null>(null);
  const dialogContainerRef = useRef<HTMLDivElement | null>(null);

  const handleEditSave = () => {
    if (editingField === 'yAxisRange') {
      const minValue = editYAxisMin ? parseFloat(editYAxisMin) : undefined;
      const maxValue = editYAxisMax ? parseFloat(editYAxisMax) : undefined;
      saveConfig({ 
        yAxisMin: minValue,
        yAxisMax: maxValue
      });
      setEditingField(null);
      setEditYAxisMin('');
      setEditYAxisMax('');
    } else if (editingField === 'startYear') {
      if (editInputValue) {
        saveConfig({ startYear: editInputValue });
      }
      setEditingField(null);
      setEditInputValue('');
    } else if (editingField === 'endYear') {
      if (editInputValue) {
        saveConfig({ endYear: editInputValue });
      }
      setEditingField(null);
      setEditInputValue('');
    }
  };

  const handleEditCancel = () => {
    setEditingField(null);
    setEditInputValue('');
    setEditYAxisMin('');
    setEditYAxisMax('');
  };

  const startEditingYAxis = () => {
    const yAxisMin = localYAxisMin ? parseFloat(localYAxisMin) : undefined;
    const yAxisMax = localYAxisMax ? parseFloat(localYAxisMax) : undefined;
    setEditingField('yAxisRange');
    setEditYAxisMin(yAxisMin !== undefined ? yAxisMin.toString() : '');
    setEditYAxisMax(yAxisMax !== undefined ? yAxisMax.toString() : '');
  };

  const startEditingYear = (field: 'startYear' | 'endYear') => {
    setEditingField(field);
    setEditInputValue(field === 'startYear' ? localStartYear : localEndYear);
  };

  useEffect(() => {
    if (editingField && dialogContainerRef.current) {
      if (editingField === 'yAxisRange') {
        setDialogPosition({
          top: window.innerHeight / 2,
          left: window.innerWidth / 2
        });
      } else {
        setDialogPosition({
          top: 20,
          left: window.innerWidth / 2
        });
      }
    }
  }, [editingField]);

  return {
    editingField,
    editInputValue,
    editYAxisMin,
    editYAxisMax,
    dialogPosition,
    minInputRef,
    maxInputRef,
    yearInputRef,
    dialogContainerRef,
    setEditingField,
    setEditInputValue,
    setEditYAxisMin,
    setEditYAxisMax,
    handleEditSave,
    handleEditCancel,
    startEditingYAxis,
    startEditingYear,
  };
}

