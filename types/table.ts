export interface TableDataProps {
  metricIds: number[];
  startDate: string;
  endDate: string;
  decimalPlaces?: number;
  formulaColumns?: Array<{
    name: string;
    formula: string;
  }>;
  height?: string;
  onConfigUpdate?: (config: {
    metricIds: number[];
    startDate: string;
    endDate: string;
    decimalPlaces?: number;
    formulaColumns?: Array<{ name: string; formula: string }>;
  }) => void;
  onHeightUpdate?: (newHeight: string) => void;
  onDelete?: () => void;
  tableDomNode?: HTMLElement;
}

export interface TableRow {
  date: string;
  [key: string]: string | number | null;
}

export interface MetricInfo {
  id: number;
  name: string;
  columnKey: string;
}

export interface FormulaColumn {
  name: string;
  formula: string;
}

