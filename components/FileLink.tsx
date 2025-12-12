'use client';

import React, { useState } from 'react';
import FilePreviewModal from './FilePreviewModal';

interface FileLinkProps {
  id?: number;
  url: string;
  fileName: string;
  fileSize?: number;
  fileType?: string;
  editable?: boolean;
}

// 获取文件图标
const getFileIcon = (fileType?: string, fileName?: string): string => {
  if (!fileType && !fileName) return '📄';
  
  const extension = fileName?.split('.').pop()?.toLowerCase() || '';
  
  if (fileType?.includes('pdf') || extension === 'pdf') return '📕';
  if (fileType?.includes('word') || extension === 'doc' || extension === 'docx') return '📘';
  if (fileType?.includes('excel') || fileType?.includes('spreadsheet') || extension === 'xls' || extension === 'xlsx') return '📗';
  if (fileType?.includes('powerpoint') || fileType?.includes('presentation') || extension === 'ppt' || extension === 'pptx') return '📙';
  if (extension === 'zip' || extension === 'rar' || extension === '7z') return '📦';
  if (extension === 'txt') return '📄';
  
  return '📄';
};

// 格式化文件大小
const formatFileSize = (bytes?: number): string => {
  if (!bytes) return '';
  
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// 判断是否可以在浏览器中预览（纯前端预览）
const canPreview = (fileType?: string, fileName?: string): boolean => {
  const extension = fileName?.split('.').pop()?.toLowerCase() || '';
  // 支持 PDF、DOCX/DOC 和 Excel 的预览
  const previewableTypes = ['pdf', 'doc', 'docx', 'xls', 'xlsx'];
  const previewableMimeTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ];
  return previewableTypes.includes(extension) || previewableMimeTypes.some(mime => fileType?.includes(mime) ?? false);
};

export default function FileLinkComponent({
  id,
  url,
  fileName,
  fileSize,
  fileType,
  editable = false,
}: FileLinkProps) {
  const [showPreview, setShowPreview] = useState(false);

  const handleDownload = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    // 如果有文件 ID，使用 API 下载；否则直接使用 URL
    if (id) {
      const downloadUrl = `/api/files/${id}?download=true`;
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = fileName;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      // 兼容旧数据（没有 ID 的文件）
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handlePreview = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    // 如果有文件ID，打开预览模态框；否则直接打开URL
    if (id) {
      setShowPreview(true);
    } else {
      // 兼容旧数据（没有ID的文件）
      window.open(url, '_blank');
    }
  };

  const icon = getFileIcon(fileType, fileName);
  const sizeText = formatFileSize(fileSize);
  const previewable = canPreview(fileType, fileName);

  return (
    <>
      <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '12px 16px',
        backgroundColor: '#f8f9fa',
        border: '1px solid #e0e0e0',
        borderRadius: '8px',
        cursor: 'pointer',
        transition: 'all 0.2s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = '#e9ecef';
        e.currentTarget.style.borderColor = '#007bff';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = '#f8f9fa';
        e.currentTarget.style.borderColor = '#e0e0e0';
      }}
    >
      <div style={{ fontSize: '32px', lineHeight: 1 }}>{icon}</div>
      
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: '14px',
            fontWeight: 500,
            color: '#212529',
            marginBottom: '4px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
          title={fileName}
        >
          {fileName}
        </div>
        {sizeText && (
          <div
            style={{
              fontSize: '12px',
              color: '#6c757d',
            }}
          >
            {sizeText}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '8px' }}>
        {previewable && (
          <button
            onClick={handlePreview}
            style={{
              padding: '6px 12px',
              backgroundColor: '#007bff',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              fontSize: '12px',
              cursor: 'pointer',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#0056b3';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#007bff';
            }}
          >
            预览
          </button>
        )}
        <button
          onClick={handleDownload}
          style={{
            padding: '6px 12px',
            backgroundColor: '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            fontSize: '12px',
            cursor: 'pointer',
            transition: 'background-color 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#218838';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#28a745';
          }}
        >
          下载
        </button>
      </div>
    </div>

    {/* 预览模态框 */}
    {id && (
      <FilePreviewModal
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
        fileId={id}
        fileName={fileName}
        fileType={fileType}
      />
    )}
    </>
  );
}

