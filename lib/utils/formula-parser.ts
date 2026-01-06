import { evaluate, create, all } from 'mathjs';

// 创建 mathjs 实例
const math = create(all);

/**
 * 公式解析器
 * 支持指标引用（A, B, C）和函数（SUM, AVG等）
 */

export interface FormulaColumn {
  name: string;
  formula: string;
  metricIndices: number[]; // 公式中使用的指标索引（0-based）
}

/**
 * 解析公式，支持单元格引用（A1, B2）和指标引用（A, B, C）
 * @param formula 用户输入的公式，如 "A1-B2", "A-B", "SUM(A1,B2,C3)"
 * @param metricCount 指标总数
 * @param rowCount 行总数（用于验证单元格引用）
 * @returns 解析后的公式和使用的指标索引
 */
export function parseFormula(formula: string, metricCount: number, rowCount: number = 0): {
  parsedFormula: string;
  metricIndices: number[];
} {
  // 移除所有空格
  const cleanedFormula = formula.replace(/\s/g, '');
  
  // 提取所有单元格引用（A1, B2, C3等）
  const cellRefPattern = /([A-Z])(\d+)/g;
  const cellRefs = Array.from(cleanedFormula.matchAll(cellRefPattern));
  
  // 提取所有单独的指标引用（A, B, C等，但不包括单元格引用中的字母）
  const standaloneMetricPattern = /\b([A-Z])(?![0-9])/g;
  const standaloneMetrics = Array.from(cleanedFormula.matchAll(standaloneMetricPattern));
  
  const metricIndices: number[] = [];
  const refToValue = new Map<string, string>(); // 引用 -> 变量名
  
  // 处理单元格引用（A1, B2等）
  cellRefs.forEach(match => {
    const fullRef = match[0]; // 如 "A1"
    const colLetter = match[1]; // 如 "A"
    const rowNum = parseInt(match[2]); // 如 1
    
    const colIndex = colLetter.charCodeAt(0) - 'A'.charCodeAt(0);
    if (colIndex >= 0 && colIndex < metricCount && rowNum >= 1 && rowNum <= rowCount) {
      const varName = `cell_${colIndex}_${rowNum - 1}`; // rowNum-1 因为行号从1开始，但数组从0开始
      refToValue.set(fullRef, varName);
      if (!metricIndices.includes(colIndex)) {
        metricIndices.push(colIndex);
      }
    }
  });
  
  // 处理单独的指标引用（A, B, C等）
  standaloneMetrics.forEach(match => {
    const ref = match[1]; // 如 "A"
    const colIndex = ref.charCodeAt(0) - 'A'.charCodeAt(0);
    if (colIndex >= 0 && colIndex < metricCount) {
      const varName = `metric${colIndex}`;
      refToValue.set(ref, varName);
      if (!metricIndices.includes(colIndex)) {
        metricIndices.push(colIndex);
      }
    }
  });
  
  // 替换公式中的引用为变量名
  let parsedFormula = cleanedFormula;
  
  // 先替换单元格引用（较长的匹配）
  refToValue.forEach((varName, ref) => {
    if (ref.match(/^[A-Z]\d+$/)) {
      // 单元格引用
      const regex = new RegExp(`\\b${ref}\\b`, 'g');
      parsedFormula = parsedFormula.replace(regex, varName);
    }
  });
  
  // 再替换单独的指标引用
  refToValue.forEach((varName, ref) => {
    if (!ref.match(/^[A-Z]\d+$/)) {
      // 单独的指标引用
      const regex = new RegExp(`\\b${ref}\\b`, 'g');
      parsedFormula = parsedFormula.replace(regex, varName);
    }
  });
  
  return {
    parsedFormula,
    metricIndices: Array.from(new Set(metricIndices)).sort()
  };
}

/**
 * 计算公式的值
 * @param formula 解析后的公式（使用 metric0, metric1 或 cell_0_0 等变量）
 * @param values 指标值数组，按顺序对应 metric0, metric1, ...
 * @param rowData 当前行的数据（用于单元格引用）
 * @param rowIndex 当前行的索引
 * @param allRowsData 所有行的数据（用于单元格引用）
 * @returns 计算结果
 */
export function evaluateFormula(
  formula: string, 
  values: (number | null)[],
  rowData?: Record<string, number | null>,
  rowIndex?: number,
  allRowsData?: Array<Record<string, number | null>>,
  metrics?: Array<{ columnKey: string }>,
  metricIndices?: number[]  // 新增：实际的列索引
): number | null {
  try {
    // 创建作用域
    const scope: Record<string, number> = {};
    
    // 添加指标变量（metric0, metric1, ... 使用实际列索引）
    values.forEach((value, index) => {
      if (value !== null && !isNaN(value)) {
        // 使用实际的列索引作为变量名，而不是迭代索引
        const actualIndex = metricIndices ? metricIndices[index] : index;
        scope[`metric${actualIndex}`] = value;
      }
    });
    
    // 添加单元格引用变量（cell_0_0, cell_1_2, ...）
    const cellRefs = formula.match(/cell_\d+_\d+/g) || [];
    for (const cellRef of cellRefs) {
      const match = cellRef.match(/cell_(\d+)_(\d+)/);
      if (match && allRowsData && metrics) {
        const colIndex = parseInt(match[1]);
        const targetRowIndex = parseInt(match[2]);
        const metric = metrics[colIndex];
        if (metric && allRowsData[targetRowIndex]) {
          const cellValue = allRowsData[targetRowIndex][metric.columnKey];
          if (cellValue !== null && cellValue !== undefined && !isNaN(cellValue)) {
            scope[cellRef] = cellValue;
          } else {
            // 如果引用的单元格值为 null，返回 null
            return null;
          }
        }
      }
    }
    
    // 检查所有引用的变量是否都有值
    const allRefs = formula.match(/(metric\d+|cell_\d+_\d+)/g) || [];
    for (const ref of allRefs) {
      if (!(ref in scope)) {
        return null;
      }
    }
    
    // 使用 mathjs 计算
    const result = math.evaluate(formula, scope);
    
    // 检查结果是否有效
    if (typeof result === 'number' && !isNaN(result) && isFinite(result)) {
      return result;
    }
    
    return null;
  } catch (error) {
    console.error('Formula evaluation error:', error);
    return null;
  }
}

/**
 * 验证公式语法
 * @param formula 用户输入的公式
 * @param metricCount 指标总数
 * @param rowCount 行总数（用于验证单元格引用）
 * @returns 是否有效
 */
export function validateFormula(formula: string, metricCount: number, rowCount: number = 0): {
  valid: boolean;
  error?: string;
} {
  if (!formula || formula.trim().length === 0) {
    return { valid: false, error: '公式不能为空' };
  }
  
  // 检查是否包含有效的引用（单元格引用或指标引用）
  const cellRefs = formula.match(/[A-Z]\d+/g) || [];
  const standaloneRefs = formula.match(/\b[A-Z](?![0-9])/g) || [];
  
  if (cellRefs.length === 0 && standaloneRefs.length === 0) {
    return { valid: false, error: '公式必须包含至少一个引用（A-Z 或 A1, B2 等）' };
  }
  
  // 检查单元格引用是否超出范围
  for (const cellRef of cellRefs) {
    const colLetter = cellRef[0];
    const rowNum = parseInt(cellRef.slice(1));
    const colIndex = colLetter.charCodeAt(0) - 'A'.charCodeAt(0);
    
    if (colIndex < 0 || colIndex >= metricCount) {
      return { valid: false, error: `单元格引用 ${cellRef} 的列超出范围（最多支持 ${metricCount} 个指标）` };
    }
    if (rowNum < 1 || rowNum > rowCount) {
      return { valid: false, error: `单元格引用 ${cellRef} 的行超出范围（最多支持 ${rowCount} 行）` };
    }
  }
  
  // 检查单独的指标引用是否超出范围
  for (const ref of standaloneRefs) {
    const index = ref.charCodeAt(0) - 'A'.charCodeAt(0);
    if (index < 0 || index >= metricCount) {
      return { valid: false, error: `指标引用 ${ref} 超出范围（最多支持 ${metricCount} 个指标）` };
    }
  }
  
  // 尝试解析公式
  try {
    const { parsedFormula } = parseFormula(formula, metricCount, rowCount);
    
    // 使用 mathjs 验证语法（不执行）
    math.parse(parsedFormula);
    
    return { valid: true };
  } catch (error: any) {
    return { valid: false, error: `公式语法错误: ${error.message}` };
  }
}

/**
 * 支持的函数列表
 */
export const SUPPORTED_FUNCTIONS = [
  'SUM',    // 求和
  'AVG',    // 平均值
  'MAX',    // 最大值
  'MIN',    // 最小值
  'ABS',    // 绝对值
  'ROUND',  // 四舍五入
  'FLOOR',  // 向下取整
  'CEIL',   // 向上取整
];

/**
 * 扩展 mathjs，添加自定义函数
 */
export function setupCustomFunctions() {
  // SUM 函数：求和多个指标
  math.import({
    SUM: function(...args: number[]) {
      return args.reduce((sum, val) => sum + (val || 0), 0);
    },
    AVG: function(...args: number[]) {
      const validArgs = args.filter(val => val !== null && !isNaN(val));
      if (validArgs.length === 0) return 0;
      return validArgs.reduce((sum, val) => sum + val, 0) / validArgs.length;
    },
    MAX: function(...args: number[]) {
      const validArgs = args.filter(val => val !== null && !isNaN(val));
      return validArgs.length > 0 ? Math.max(...validArgs) : 0;
    },
    MIN: function(...args: number[]) {
      const validArgs = args.filter(val => val !== null && !isNaN(val));
      return validArgs.length > 0 ? Math.min(...validArgs) : 0;
    },
  }, { override: true });
}

// 初始化自定义函数
setupCustomFunctions();

