/**
 * Quill 粘贴事件处理工具
 * 处理 Delta JSON、Chart、MultiColumn 等特殊格式的粘贴
 */

export function createPasteHandler(quill: any) {
  return (e: ClipboardEvent) => {
    const clipboardData = e.clipboardData;
    if (!clipboardData) {
      return;
    }

    const pastedText = clipboardData.getData('text/plain');
    if (!pastedText || !pastedText.trim()) {
      return;
    }

    // 尝试解析粘贴的文本，检查是否是 delta JSON 格式
    try {
      const json = JSON.parse(pastedText.trim());
      
      // 检查是否是完整的 delta JSON 格式（包含 ops 数组）
      if (json && Array.isArray(json.ops) && json.ops.length > 0) {
        // 使用 Quill 官方 API 获取光标位置
        const selection = quill.getSelection(true);
        
        if (!selection) {
          return;
        }
        
        // 完全阻止默认粘贴行为
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        
        const insertIndex = selection.index;
        
        // 删除选中的内容（如果有）
        if (selection.length > 0) {
          quill.deleteText(selection.index, selection.length, 'user');
        }
        
        // 使用 Quill 的 Delta 类来处理完整的 delta
        const QuillClass = quill.constructor;
        const Delta = QuillClass.import('delta');
        const deltaToInsert = new Delta(json.ops);
        
        // 在光标位置插入完整的 delta 内容
        // 使用 updateContents 方法在指定位置插入 delta
        const insertDelta = new Delta()
          .retain(insertIndex)  // 保留插入位置之前的内容
          .concat(deltaToInsert); // 插入要粘贴的 delta
        
        quill.updateContents(insertDelta, 'user');
        
        // 计算新光标位置（插入内容的末尾）
        const insertedLength = deltaToInsert.length();
        quill.setSelection(insertIndex + insertedLength, 0, 'user');
        
        return false;
      }
      
      // 检查是否是单个 chart delta 格式（向后兼容）
      if (json && json.insert && json.insert.chart) {
        const chartValue = json.insert.chart;
        
        // 验证 chart 值是否有效
        if (chartValue && typeof chartValue.metricId === 'number') {
          // 使用 Quill 官方 API 获取光标位置
          const selection = quill.getSelection(true);
          
          if (!selection) {
            return;
          }
          
          // 完全阻止默认粘贴行为
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          
          const insertIndex = selection.index;
          
          // 删除选中的内容（如果有）
          if (selection.length > 0) {
            quill.deleteText(selection.index, selection.length, 'user');
          }
          
          // 使用 Quill 官方 API 插入 chart blot
          quill.insertEmbed(insertIndex, 'chart', chartValue, 'user');
          
          // 将光标移动到插入的 chart 之后
          quill.setSelection(insertIndex + 1, 0, 'user');
          
          return false;
        }
      }
      
      // 检查是否是单个 multiColumn delta 格式（向后兼容）
      if (json && json.insert && json.insert.multiColumn) {
        const multiColumnValue = json.insert.multiColumn;
        
        // 验证 multiColumn 值是否有效
        if (multiColumnValue && 
            typeof multiColumnValue.columns === 'number' && 
            typeof multiColumnValue.rows === 'number' &&
            typeof multiColumnValue.height === 'string') {
          
          // 使用 Quill 官方 API 获取光标位置
          const selection = quill.getSelection(true);
          
          if (!selection) {
            return;
          }
          
          // 完全阻止默认粘贴行为
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          
          const insertIndex = selection.index;
          
          // 删除选中的内容（如果有）
          if (selection.length > 0) {
            quill.deleteText(selection.index, selection.length, 'user');
          }
          
          // 使用 Quill 官方 API 插入 multiColumn blot
          quill.insertEmbed(insertIndex, 'multiColumn', multiColumnValue, 'user');
          
          // 将光标移动到插入的 multiColumn 之后
          quill.setSelection(insertIndex + 1, 0, 'user');
          
          return false;
        }
      }
    } catch (e) {
      // 不是有效的 JSON 或不是 delta 格式，让 Quill 正常处理
    }
  };
}

