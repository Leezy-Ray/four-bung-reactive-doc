'use client';

import { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';

interface ExcelViewerProps {
  fileUrl: string;
}

export default function ExcelViewer({ fileUrl }: ExcelViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheets, setSheets] = useState<Array<{ name: string; data: any[][] }>>([]);
  const [activeSheetIndex, setActiveSheetIndex] = useState(0);

  useEffect(() => {
    const loadDocument = async () => {
      if (!containerRef.current) {
        console.error('ExcelViewer: containerRef.current 为空');
        return;
      }
      
      try {
        setLoading(true);
        setError(null);
        
       
        
        // 从 API 获取文件
        const response = await fetch(fileUrl);
      
        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          console.error('ExcelViewer: 响应错误:', errorText);
          throw new Error(`文件加载失败: ${response.status} ${response.statusText}. ${errorText.substring(0, 100)}`);
        }
        
     
   
        // 使用 ArrayBuffer
        const arrayBuffer = await response.arrayBuffer();
     
        
        // 检查数据大小
        if (arrayBuffer.byteLength === 0) {
          throw new Error('文件内容为空');
        }
        
        // 解析 Excel 文件
        try {
          const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    
          
          // 解析所有工作表
          const parsedSheets = workbook.SheetNames.map((sheetName) => {
            const worksheet = workbook.Sheets[sheetName];
            // 将工作表转换为 JSON 数组（二维数组）
            const data = XLSX.utils.sheet_to_json(worksheet, { 
              header: 1, 
              defval: '', 
              raw: false 
            }) as any[][];
            
            return {
              name: sheetName,
              data: data,
            };
          });
          
       
          setSheets(parsedSheets);
          setActiveSheetIndex(0);
          setLoading(false);
        } catch (parseError) {
          console.error('ExcelViewer: 解析错误详情:', parseError);
          console.error('ExcelViewer: 错误堆栈:', parseError instanceof Error ? parseError.stack : '无堆栈信息');
          throw new Error(`Excel 解析失败: ${parseError instanceof Error ? parseError.message : '未知错误'}`);
        }
      } catch (err) {
        console.error('ExcelViewer: 加载错误:', err);
        setError(err instanceof Error ? err.message : '预览失败');
        setLoading(false);
      }
    };


      loadDocument();

  }, [fileUrl]);

  // 渲染表格
  const renderTable = (data: any[][]) => {
    if (!data || data.length === 0) {
      return <div className="text-gray-500 text-center py-8">工作表为空</div>;
    }

    // 获取最大列数
    const maxCols = Math.max(...data.map(row => row.length), 0);
    
    return (
      <div className="overflow-auto w-full h-full">
        <table className="min-w-full border-collapse border border-gray-300 bg-white shadow-sm">
          <tbody>
            {data.map((row, rowIndex) => (
              <tr 
                key={rowIndex} 
                className={`${rowIndex === 0 ? 'bg-gray-100 font-semibold sticky top-0 z-10' : 'hover:bg-gray-50'} transition-colors`}
              >
                {Array.from({ length: maxCols }).map((_, colIndex) => {
                  const cellValue = row[colIndex] !== undefined ? row[colIndex] : '';
                  const isEmpty = cellValue === null || cellValue === undefined || cellValue === '';
                  return (
                    <td
                      key={colIndex}
                      className={`border border-gray-300 px-4 py-2 text-sm ${isEmpty ? 'bg-gray-50' : ''}`}
                      style={{ minWidth: '120px', whiteSpace: 'nowrap' }}
                    >
                      {cellValue !== null && cellValue !== undefined ? String(cellValue) : ''}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="excel-viewer w-full h-full flex flex-col">
      {loading && (
        <div className="flex items-center justify-center py-8">
          <div className="text-gray-500">加载中...</div>
        </div>
      )}
      
      {error && (
        <div className="flex items-center justify-center py-8">
          <div className="text-red-500">错误: {error}</div>
        </div>
      )}
      
      {!loading && !error && sheets.length > 0 && (
        <>
          {/* 工作表切换标签 */}
          {sheets.length > 1 && (
            <div className="flex gap-2 mb-4 border-b border-gray-300 pb-2 overflow-x-auto">
              {sheets.map((sheet, index) => (
                <button
                  key={index}
                  onClick={() => setActiveSheetIndex(index)}
                  className={`px-4 py-2 rounded-t-lg transition-colors whitespace-nowrap ${
                    activeSheetIndex === index
                      ? 'bg-blue-500 text-white shadow-sm'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  {sheet.name}
                </button>
              ))}
            </div>
          )}
          
          {/* 表格容器 */}
          <div ref={containerRef} className="flex-1 overflow-auto bg-white rounded">
            {renderTable(sheets[activeSheetIndex]?.data || [])}
          </div>
        </>
      )}
      
      {/* 隐藏的容器，用于确保 ref 始终存在 */}
      {loading && <div ref={containerRef} style={{ display: 'none' }} />}
    </div>
  );
}

