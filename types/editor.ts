import type { ContentDelta } from './content';

// TocItem 类型
export type TocItem = {
  id: number;
  title: string;
  level: number;
  content?: ContentDelta | null;
  children?: TocItem[];
  documentId?: number;
  nodeId?: number; // 对于私有文档，保存 nodes_user.id；对于公共文档，保存 nodes.id
  isPublic?: boolean; // 是否是公共文档
};

// 文档权限类型
export type DocumentPermission = 'edit' | 'view' | 'none' | null;

// 删除确认对话框状态
export type DeleteConfirmState = {
  item: TocItem;
  parentItem?: TocItem;
} | null;

