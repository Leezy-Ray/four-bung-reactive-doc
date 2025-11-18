import { auth } from "@/app/(auth)/auth";
import { getDocumentPermission, isDocumentOwner } from "@/lib/db/queries";

export type Permission = "edit" | "view" | "none";

/**
 * 检查用户对文档的权限
 */
export async function checkDocumentPermission(
  documentId: number,
  userId: number
): Promise<Permission> {
  // 检查是否是文档所有者
  const isOwner = await isDocumentOwner(documentId, userId);
  if (isOwner) {
    return "edit"; // 所有者默认有编辑权限
  }

  // 检查权限表
  const permission = await getDocumentPermission(documentId, userId);
  return permission || "none";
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

