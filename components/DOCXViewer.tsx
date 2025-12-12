'use client';

import { useEffect, useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';

interface DOCXViewerProps {
  fileUrl: string;
}

export default function DOCXViewer({ fileUrl }: DOCXViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadDocument = async () => {
      // 等待 DOM 渲染完成
      if (!containerRef.current) {
        console.error('DOCXViewer: containerRef.current 为空');
        return;
      }
      
      try {
        setLoading(true);
        setError(null);
        
        console.log('DOCXViewer: 开始加载文件:', fileUrl);
        
        // 从 API 获取文件
        const response = await fetch(fileUrl);
        console.log('DOCXViewer: 响应状态:', response.status, response.statusText);
        
        if (!response.ok) {
          const errorText = await response.text().catch(() => '');
          console.error('DOCXViewer: 响应错误:', errorText);
          throw new Error(`文件加载失败: ${response.status} ${response.statusText}. ${errorText.substring(0, 100)}`);
        }
        
        // 检查 Content-Type
        const contentType = response.headers.get('content-type');
        console.log('DOCXViewer: Content-Type:', contentType);
        
        // 使用 ArrayBuffer 而不是 Blob（docx-preview 需要 ArrayBuffer）
        const arrayBuffer = await response.arrayBuffer();
        console.log('DOCXViewer: 文件大小:', arrayBuffer.byteLength, 'bytes');
        
        // 检查数据大小
        if (arrayBuffer.byteLength === 0) {
          throw new Error('文件内容为空');
        }
        
        // 检查是否是有效的 DOCX 文件（DOCX 文件是 ZIP 格式）
        const uint8Array = new Uint8Array(arrayBuffer);
        const isZip = uint8Array[0] === 0x50 && uint8Array[1] === 0x4B; // PK (ZIP 文件头)
        console.log('DOCXViewer: 是否为 ZIP 格式:', isZip);
        
        if (!isZip) {
          throw new Error('文件格式不正确，DOCX 文件应该是 ZIP 格式');
        }
        
  
        
        // 清空容器
        containerRef.current.innerHTML = '';
        console.log('DOCXViewer: 容器已清空，开始渲染...');
        
        // 渲染 DOCX - docx-preview 需要 ArrayBuffer
        try {
          await renderAsync(
            arrayBuffer, 
            containerRef.current, 
            undefined, // styleContainer 为 undefined，样式会渲染到 bodyContainer
            {
              className: 'docx-wrapper',
              inWrapper: true,
              ignoreWidth: false,
              ignoreHeight: false,
              ignoreFonts: false,
              breakPages: true,
              ignoreLastRenderedPageBreak: true,
            }
          );
          
    
          setLoading(false);
        } catch (renderError) {
          console.error('DOCXViewer: 渲染错误详情:', renderError);
          console.error('DOCXViewer: 错误堆栈:', renderError instanceof Error ? renderError.stack : '无堆栈信息');
          throw new Error(`DOCX 渲染失败: ${renderError instanceof Error ? renderError.message : '未知错误'}`);
        }
      } catch (err) {
        console.error('DOCXViewer: 加载错误:', err);
        setError(err instanceof Error ? err.message : '预览失败');
        setLoading(false);
      }
    };

  
    loadDocument();


 
  }, [fileUrl]);

  return (
    <div className="docx-viewer w-full">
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
      
      {/* 容器必须始终存在，即使是在加载或错误状态 */}
      <div
        ref={containerRef}
        style={{
          padding: loading || error ? '0' : '40px',
          backgroundColor: '#fff',
          minHeight: loading || error ? 'auto' : '100%',
          display: loading || error ? 'none' : 'block',
        }}
      />
    </div>
  );
}

