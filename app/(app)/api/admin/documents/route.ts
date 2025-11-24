import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { isAdmin } from '@/lib/auth/permissions';
import { getAllDocuments } from '@/lib/db/queries';
import { db } from '@/lib/db/queries';
import { nodes, users, nodesUser } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

// 获取所有文档（仅管理员）
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 只有管理员可以查看所有文档
    if (!(await isAdmin())) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Admin access required' },
        { status: 403 }
      );
    }

    const documents = await getAllDocuments();
    
    // 获取每个文档关联的节点信息（用于显示文档标题）和所有者信息
    const documentsWithInfo = await Promise.all(
      documents.map(async (doc) => {
        // 获取关联的节点
        const [node] = await db
          .select({ id: nodes.id, title: nodes.title })
          .from(nodes)
          .where(eq(nodes.documentId, doc.id))
          .limit(1);
        
        // 获取所有者信息
        let owner = null;
        if (!doc.isPublic) {
          // 私有文档：通过 nodesUser 表查找所有者
          const [nodeUser] = await db
            .select({ ownerId: nodesUser.ownerId })
            .from(nodesUser)
            .where(eq(nodesUser.documentId, doc.id))
            .limit(1);
          
          if (nodeUser?.ownerId) {
            const [ownerData] = await db
              .select({ id: users.id, email: users.email, name: users.name })
              .from(users)
              .where(eq(users.id, nodeUser.ownerId))
              .limit(1);
            owner = ownerData;
          }
        }
        // 公共文档没有所有者概念，owner 保持为 null

        return {
          ...doc,
          nodeTitle: node?.title || `文档 #${doc.id}`,
          owner: owner ? { id: owner.id, email: owner.email, name: owner.name } : null,
        };
      })
    );

    return NextResponse.json({ success: true, data: documentsWithInfo });
  } catch (error) {
    console.error('Error fetching documents:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch documents' },
      { status: 500 }
    );
  }
}

