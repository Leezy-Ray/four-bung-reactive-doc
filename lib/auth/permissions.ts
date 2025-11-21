import { auth } from "@/app/(auth)/auth";
import { getDocumentPermission, isDocumentOwner, getDocumentPermissionOptimized } from "@/lib/db/queries";

export type Permission = "edit" | "view" | "none";

/**
 * 检查用户对文档的权限
 * 优化版本：使用一次性查询减少数据库往返
 */
export async function checkDocumentPermission(
  documentId: number,
  userId: number
): Promise<Permission> {
  // 使用优化版本一次性获取权限信息
  const { permission } = await getDocumentPermissionOptimized(documentId, userId);
  return permission;
}

/**
 * 检查用户是否有编辑权限
 */
export async function canEditDocument(
  documentId: number
): Promise<boolean> {
  const session = await auth();
  if (!session?.user) {
    return false;
  }

  const permission = await checkDocumentPermission(
    documentId,
    session.user.id
  );
  return permission === "edit";
}

/**
 * 检查用户是否有查看权限
 */
export async function canViewDocument(
  documentId: number
): Promise<boolean> {
  const session = await auth();
  if (!session?.user) {
    return false;
  }

  const permission = await checkDocumentPermission(
    documentId,
    session.user.id
  );
  return permission === "edit" || permission === "view";
}

/**
 * 检查用户是否是管理员
 */
export async function isAdmin(): Promise<boolean> {
  const session = await auth();
  return session?.user?.role === "admin";
}

