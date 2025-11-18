'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useCallback, useState } from 'react';
import RichTextEditor from '@/components/RichTextEditor';
import SaveNotification from '@/components/SaveNotification';
import { useEditor } from './context';
import type { ContentDelta } from '@/types/content';
import { emptyDelta } from '@/types/content';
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
  const lastContentRef = useRef<ContentDelta | null | undefined>(undefined); // 记录上次设置的内容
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

  // 比较两个 ContentDelta 是否相同（深度比较）
  const isContentEqual = (a: ContentDelta | null | undefined, b: ContentDelta | null | undefined): boolean => {
    if (a === b) return true;
    if (!a || !b) return false;
    if (!a.ops || !b.ops) return false;
    if (a.ops.length !== b.ops.length) return false;
    
    // 深度比较每个 op
    for (let i = 0; i < a.ops.length; i++) {
      const opA = a.ops[i];
      const opB = b.ops[i];
      
      // 比较 insert
      if (typeof opA.insert !== typeof opB.insert) return false;
      
      if (typeof opA.insert === 'string') {
        if (opA.insert !== opB.insert) return false;
      } else if (typeof opA.insert === 'object' && opA.insert !== null) {
        // 对于嵌入对象，比较关键字段
        const insertA = opA.insert as any;
        const insertB = opB.insert as any;
        
        // 检查是否是文件嵌入
        if ('file' in insertA && 'file' in insertB) {
          const fileA = insertA.file;
          const fileB = insertB.file;
          if (fileA.url !== fileB.url || fileA.fileName !== fileB.fileName) {
            return false;
          }
        } else if (JSON.stringify(insertA) !== JSON.stringify(insertB)) {
          return false;
        }
      }
      
      // 比较 attributes（简化比较）
      const attrsA = (opA as any).attributes || {};
      const attrsB = (opB as any).attributes || {};
      if (JSON.stringify(attrsA) !== JSON.stringify(attrsB)) {
        return false;
      }
    }
    
    return true;
  };

  // 当编辑器引用或内容改变时，更新编辑器内容
  useEffect(() => {
    // 检查内容是否真的改变了
    if (isContentEqual(content, lastContentRef.current)) {
      return;
    }
    
    // 如果编辑器当前有内容，且新内容为空或未定义，不重置（避免清空用户正在编辑的内容）
    if ((content === null || content === undefined) && localEditorRef.current) {
      const currentEditorContent = localEditorRef.current.getContent();
      if (currentEditorContent && currentEditorContent.ops && currentEditorContent.ops.length > 0) {
        // 检查当前编辑器内容是否包含实际内容（不只是换行符）
        const hasRealContent = currentEditorContent.ops.some(op => {
          if (typeof op.insert === 'string') {
            return op.insert.trim() !== '';
          }
          return true; // 嵌入对象（文件、图表等）也算实际内容
        });
        if (hasRealContent) {
          return;
        }
      }
    }
    
    const setContentToEditor = () => {
      if (localEditorRef.current && typeof localEditorRef.current.setContent === 'function') {
        // 只有当 content 明确存在时才设置内容
        // 如果 content 为 null 或 undefined，不设置（避免清空已有内容）
        if (content !== null && content !== undefined) {
          localEditorRef.current.setContent(content);
          lastContentRef.current = content; // 更新记录的内容
        } else {
          lastContentRef.current = content; // 更新记录的内容（即使是 null/undefined）
        }
        return true;
      }
      return false;
    };
    
    // 尝试立即设置内容
    if (!setContentToEditor()) {
      // 如果编辑器还没有准备好，等待一下再试
      // 使用 setTimeout 延迟重试，确保编辑器已经初始化
      const timer = setTimeout(() => {
        setContentToEditor();
      }, 100);
      return () => clearTimeout(timer);
    }
    
    // 如果 content === null 或 undefined，不执行任何操作（保持编辑器当前状态）
    // 这样可以避免在切换文档或页面刷新时清空编辑器
  }, [content]);

  // 保存为 JSON 文件
  const handleSaveAsFile = useCallback(() => {
    if (localEditorRef.current && typeof localEditorRef.current.getContent === 'function') {
      const currentContent: ContentDelta = localEditorRef.current.getContent();
      
      // 先调用 onSave 保存到内存
      if (onSave) {
        onSave(currentContent);
      }

      // 构建要保存的 JSON 对象
      const documentFile: DocumentFile = {
        path: documentPath || '未命名文档',
        content: currentContent,
        savedAt: new Date().toISOString(),
      };

      // 转换为 JSON 字符串
      const jsonString = JSON.stringify(documentFile, null, 2);
      
      // 创建 Blob 对象
      const blob = new Blob([jsonString], { type: 'application/json' });
      
      // 创建下载链接
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      
      // 生成文件名（使用路径，替换特殊字符）
      const fileName = `${(documentPath || 'document').replace(/[\/\\:*?"<>|]/g, '_')}_${new Date().toISOString().split('T')[0]}.json`;
      link.download = fileName;
      
      // 触发下载
      document.body.appendChild(link);
      link.click();
      
      // 清理
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  }, [localEditorRef, documentPath, onSave]);

  // 获取内容的函数（保存到数据库）
  const handleSave = async () => {
    if (!localEditorRef.current || typeof localEditorRef.current.getContent !== 'function') {
      setNotification({
        show: true,
        success: false,
        message: '编辑器未初始化，无法保存',
      });
      return;
    }

    if (!onSave) {
      setNotification({
        show: true,
        success: false,
        message: '保存回调未配置',
      });
      return;
    }

    try {
      const currentContent: ContentDelta = localEditorRef.current.getContent();
      
      // 调用 onSave，它现在是异步的并会保存到数据库
      await onSave(currentContent);
      
      // 显示成功通知
      setNotification({
        show: true,
        success: true,
        message: `文档已成功保存到数据库\n路径：${documentPath || '未命名文档'}`,
      });
    } catch (error: any) {
      // 显示失败通知
      setNotification({
        show: true,
        success: false,
        message: `保存失败：${error?.message || '未知错误'}\n请检查网络连接或联系管理员`,
      });
    }
  };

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
      <div className="flex-1 border rounded-lg overflow-hidden">
        <RichTextEditor 
          ref={(element) => {
            if (element) {
              localEditorRef.current = element;
              // 同步到 context
              if (contextEditorRef) {
                contextEditorRef.current = element;
              }
              // 只在编辑器为空且 content 有值时，才设置内容
              // 避免覆盖用户正在编辑的内容（如刚插入的文件）
              if (content !== null && content !== undefined && typeof element.getContent === 'function') {
                setTimeout(() => {
                  try {
                    const currentContent = element.getContent();
                    // 检查编辑器是否为空（只有换行符或没有内容）
                    const isEmpty = !currentContent || 
                      !currentContent.ops || 
                      currentContent.ops.length === 0 ||
                      (currentContent.ops.length === 1 && 
                       typeof currentContent.ops[0].insert === 'string' && 
                       currentContent.ops[0].insert.trim() === '');
                    
                    if (isEmpty) {
                      if (element && typeof element.setContent === 'function') {
                        element.setContent(content);
                        lastContentRef.current = content; // 更新记录
                      }
                    }
                  } catch (error) {
                    console.error('[page.tsx] Error checking editor content:', error);
                  }
                }, 50);
              }
            }
          }}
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
        <button 
          onClick={() => fileInputRef.current?.click()}
          className="bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded-md text-sm"
        >
          上传 JSON 文件
        </button>
        <button 
          onClick={handleSave}
          className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-md text-sm cursor-pointer transition-colors"
        >
          保存文档
        </button>
        <button 
          onClick={handleSaveAsFile}
          className="bg-purple-500 hover:bg-purple-600 text-white px-4 py-2 rounded-md text-sm"
        >
          保存为 JSON 文件
        </button>
      </div>
    </div>
    </>
  );
}