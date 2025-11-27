'use client';

import React from 'react';

import { useEffect, useRef, useCallback, useState } from 'react';
import RichTextEditor from '@/components/RichTextEditor';
import SaveNotification from '@/components/SaveNotification';
import { useEditor } from './context';
import type { ContentDelta } from '@/types/content';

import type { RichTextEditorHandle } from '@/components/RichTextEditor';

// 定义保存的 JSON 文件格式
interface DocumentFile {
  path: string; // 文档路径
  content: ContentDelta; // 文档内容
  savedAt: string; // 保存时间
}

export default function EditorPage() {
  // 从 context 获取 content、onSave、editorRef 和 documentPath
  const { content, onSave, editorRef: contextEditorRef, documentPath } = useEditor();
  const localEditorRef = useRef<RichTextEditorHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notification, setNotification] = useState<{ show: boolean; success: boolean; message: string }>({
    show: false,
    success: false,
    message: '',
  });

  // 将 localEditorRef 同步到 context 的 editorRef
  useEffect(() => {
    if (contextEditorRef) {
      contextEditorRef.current = localEditorRef.current;
    }
  }, [contextEditorRef]);

  

  // // 获取内容的函数（保存到数据库）
  // const handleSave = async () => {
  //   if (!localEditorRef.current || typeof localEditorRef.current.getContent !== 'function') {
  //     setNotification({
  //       show: true,
  //       success: false,
  //       message: '编辑器未初始化，无法保存',
  //     });
  //     return;
  //   }

  //   if (!onSave) {
  //     setNotification({
  //       show: true,
  //       success: false,
  //       message: '保存回调未配置',
  //     });
  //     return;
  //   }

  //   try {
  //     const currentContent: ContentDelta = localEditorRef.current.getContent();
      
  //     // 调用 onSave，它现在是异步的并会保存到数据库
  //     await onSave(currentContent);
      
  //     // 显示成功通知
  //     setNotification({
  //       show: true,
  //       success: true,
  //       message: `文档已成功保存到数据库\n路径：${documentPath || '未命名文档'}`,
  //     });
  //   } catch (error: any) {
  //     // 显示失败通知
  //     setNotification({
  //       show: true,
  //       success: false,
  //       message: `保存失败：${error?.message || '未知错误'}\n请检查网络连接或联系管理员`,
  //     });
  //   }
  // };

  // 处理文件上传
  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // 检查文件类型
    if (!file.name.endsWith('.json')) {
      alert('请上传 JSON 格式的文件');
      return;
    }

    // 读取文件内容
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const documentFile: DocumentFile = JSON.parse(text);

        // 验证文件格式
        if (!documentFile.content || !documentFile.content.ops) {
          alert('文件格式不正确：缺少 content 字段');
          return;
        }

        // 加载内容到编辑器
        if (localEditorRef.current && typeof localEditorRef.current.setContent === 'function') {
          localEditorRef.current.setContent(documentFile.content);
          
          // 如果 onSave 存在，也保存到内存
          if (onSave) {
            onSave(documentFile.content);
          }
        }

        // 显示成功消息
        alert(`成功加载文档：${documentFile.path || '未命名文档'}\n保存时间：${documentFile.savedAt ? new Date(documentFile.savedAt).toLocaleString() : '未知'}`);
      } catch (error) {
        console.error('解析 JSON 文件失败:', error);
        alert('文件解析失败，请确保文件格式正确');
      }
    };

    reader.onerror = () => {
      alert('读取文件失败');
    };

    reader.readAsText(file);

    // 清空 input，以便可以重复上传同一个文件
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [localEditorRef, onSave]);

  return (
    <>
      <SaveNotification
        show={notification.show}
        success={notification.success}
        message={notification.message}
        onClose={() => setNotification({ ...notification, show: false })}
      />
      <div style={{ height: '100%', minHeight: '400px' }} className="h-full flex flex-col">
      <div className="flex-1 rounded-lg overflow-hidden">
        <RichTextEditor 
          ref={(element) => {
            if (element) {
              localEditorRef.current = element;
              // 同步到 context
              if (contextEditorRef) {
                contextEditorRef.current = element;
              }
            }
          }}
          content={content}
        />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleFileUpload}
          style={{ display: 'none' }}
        />

        {/* <button 
          onClick={handleSave}
          className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md text-sm cursor-pointer transition-colors"
        >
          保存文档
        </button> */}
      
      </div>
    </div>
    </>
  );
}