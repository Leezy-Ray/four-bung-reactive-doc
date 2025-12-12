'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';

// 动态导入预览组件（按需加载，减少初始包大小）
const PDFViewer = dynamic(() => import('./PDFViewer'), { 
  ssr: false,
  loading: () => <div className="flex items-center justify-center py-8 text-gray-500">加载预览组件...</div>
});

const DOCXViewer = dynamic(() => import('./DOCXViewer'), { 
  ssr: false,
  loading: () => <div className="flex items-center justify-center py-8 text-gray-500">加载预览组件...</div>
});

const ExcelViewer = dynamic(() => import('./ExcelViewer'), { 
  ssr: false,
  loading: () => <div className="flex items-center justify-center py-8 text-gray-500">加载预览组件...</div>
});

interface FilePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileId: number;
  fileName: string;
  fileType?: string;
}

export default function FilePreviewModal({
  isOpen,
  onClose,
  fileId,
  fileName,
  fileType,
}: FilePreviewModalProps) {
  // 阻止背景滚动
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  // ESC 键关闭
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      window.addEventListener('keydown', handleEscape);
    }

    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const extension = fileName.split('.').pop()?.toLowerCase() || '';
  const isPDF = extension === 'pdf' || fileType?.includes('pdf');
  const isDOCX = extension === 'docx' || extension === 'doc' || fileType?.includes('word') || fileType?.includes('msword');
  const isExcel = extension === 'xlsx' || extension === 'xls' || fileType?.includes('excel') || fileType?.includes('spreadsheet');
  
  const fileUrl = `/api/files/${fileId}?preview=true`;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg w-full h-full max-w-6xl max-h-[90vh] flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部 */}
        <div className="flex justify-between items-center p-4 border-b bg-gray-50 rounded-t-lg">
          <h3 className="text-lg font-semibold text-gray-800 truncate flex-1 mr-4">
            {fileName}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-2xl font-bold w-8 h-8 flex items-center justify-center rounded hover:bg-gray-200 transition-colors"
            aria-label="关闭"
          >
            ×
          </button>
        </div>

        {/* 预览内容 */}
        <div className="flex-1 overflow-auto p-4 bg-gray-100">
          {isPDF && <PDFViewer fileUrl={fileUrl} />}
          {isDOCX && <DOCXViewer fileUrl={fileUrl} />}
          {isExcel && <ExcelViewer fileUrl={fileUrl} />}
          {!isPDF && !isDOCX && !isExcel && (
            <div className="flex items-center justify-center h-full">
              <div className="text-gray-500">
                暂不支持此文件格式的预览，请下载后查看
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

