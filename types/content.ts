// Delta JSON 格式类型定义

// 文本属性
export type TextAttributes = {
  header?: 1 | 2 | 3 | 4;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  list?: 'ordered' | 'bullet';
  link?: string;
  color?: string;
  background?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  [key: string]: any;
};

// 图表嵌入类型
export type ChartEmbed = {
  chart: {
    type: 'chart-data'; // 使用 chart-data 类型标识
    metricId: number;
    startYear?: string;
    endYear?: string;
    yAxisMin?: number;
    yAxisMax?: number;
    width?: string;
    height?: string;
    // 位置和大小（用于拖拽和调整大小）
    position?: {
      x?: number;
      y?: number;
    };
    [key: string]: any;
  };
};

// Delta 操作类型
export type DeltaOperation = 
  | { insert: string; attributes?: TextAttributes }
  | { insert: ChartEmbed | { [key: string]: any } };

// Delta 格式（Quill 原生格式）
export type ContentDelta = {
  ops: DeltaOperation[];
};

// 默认空 Delta
export const emptyDelta: ContentDelta = {
  ops: [{ insert: '\n' }]
};

// 检查 Delta 是否为空
export function isDeltaEmpty(delta: ContentDelta | null | undefined): boolean {
  if (!delta || !delta.ops || delta.ops.length === 0) {
    return true;
  }
  
  // 检查是否只有换行符
  const hasOnlyNewlines = delta.ops.every(op => {
    if (typeof op.insert === 'string') {
      return op.insert === '\n' || op.insert.trim() === '';
    }
    return false;
  });
  
  return hasOnlyNewlines;
}

// 从 HTML 字符串创建 Delta（辅助函数，实际应该在 Quill 中处理）
export function createDeltaFromHTML(html: string): ContentDelta {
  // 这里返回空 Delta，实际转换应该在 RichTextEditor 组件中通过 Quill 的 clipboard.convert 完成
  return emptyDelta;
}

/**
 * 从 Delta 格式中提取纯文本
 * 用于全文搜索索引
 */
export function extractTextFromDelta(delta: ContentDelta | null | undefined): string {
  if (!delta || !delta.ops || delta.ops.length === 0) {
    return '';
  }
  
  return delta.ops
    .filter(op => typeof op.insert === 'string')
    .map(op => op.insert as string)
    .join('')
    .replace(/\n+/g, ' ') // 将多个换行符替换为空格
    .trim();
}
