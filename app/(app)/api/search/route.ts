import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/app/(auth)/auth';
import { db } from '@/lib/db/queries';
import { documentsPublic, documentsPrivate, documentPermissions, nodesUser } from '@/lib/db/schema';
import { eq, and, or, sql } from 'drizzle-orm';

/**
 * GET - 搜索文档
 * 搜索用户有权限的公共文档和私有文档
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const offset = (page - 1) * limit;

    if (!query.trim()) {
      return NextResponse.json(
        { success: false, error: 'Query is required' },
        { status: 400 }
      );
    }

    const userId = session.user.id;

    // 构建搜索查询
    // 对于中文搜索，使用 LIKE/ILIKE 作为主要方式，全文搜索作为补充
    // 转义特殊字符以避免 SQL 注入（LIKE 需要转义 % 和 _）
    const escapedQuery = query.replace(/'/g, "''").replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
    // 使用 sql.raw 构建 LIKE 模式，确保正确转义
    const likePattern = sql.raw(`'%${escapedQuery}%'`);
    
    // 同时使用全文搜索（对英文和数字更有效）
    const tsQuery = sql.raw(`plainto_tsquery('simple', '${escapedQuery}')`);

    // 1. 搜索公共文档（有查看或编辑权限的）
        // 计算相关性分数的表达式（需要在 ORDER BY 中重复使用）
        // 使用 LIKE 匹配（对中文更有效）
        const publicRelevanceExpr = sql<number>`(
          CASE 
            WHEN COALESCE(${documentsPublic.title}, '') ILIKE ${likePattern}
            THEN 2.0
            ELSE 0.0
          END +
          CASE 
            WHEN COALESCE(${documentsPublic.searchText}, '') ILIKE ${likePattern}
            THEN 1.0
            ELSE 0.0
          END
        )`;
    
    const publicDocs = await db
      .select({
        id: documentsPublic.id,
        title: documentsPublic.title,
        searchText: documentsPublic.searchText, // 添加 searchText 用于提取片段
        createdAt: documentsPublic.createdAt,
        updatedAt: documentsPublic.updatedAt,
        isPublic: sql<boolean>`true`,
        permission: documentPermissions.permission,
        // 计算相关性分数（标题匹配权重更高）
        relevance: publicRelevanceExpr,
      })
      .from(documentsPublic)
      .innerJoin(
        documentPermissions,
        eq(documentPermissions.documentId, documentsPublic.id)
      )
      .where(
        and(
          eq(documentPermissions.userId, userId),
          or(
            eq(documentPermissions.permission, 'view'),
            eq(documentPermissions.permission, 'edit')
          ),
          or(
            // 标题匹配（使用 LIKE 支持中文）
            sql`COALESCE(${documentsPublic.title}, '') ILIKE ${likePattern}`,
            // 内容匹配（使用 LIKE 支持中文）
            sql`COALESCE(${documentsPublic.searchText}, '') ILIKE ${likePattern}`,
            // 全文搜索（作为补充，对英文更有效）
            sql`to_tsvector('simple', COALESCE(${documentsPublic.title}, '')) @@ ${tsQuery}`,
            sql`to_tsvector('simple', COALESCE(${documentsPublic.searchText}, '')) @@ ${tsQuery}`
          )
        )
      )
      .orderBy(sql`${publicRelevanceExpr} DESC`, sql`${documentsPublic.updatedAt} DESC`)
      .limit(limit)
      .offset(offset);

    // 2. 搜索私有文档
        // 计算相关性分数的表达式（需要在 ORDER BY 中重复使用）
        // 使用 LIKE 匹配（对中文更有效）
        const privateRelevanceExpr = sql<number>`(
          CASE 
            WHEN COALESCE(${documentsPrivate.title}, '') ILIKE ${likePattern}
            THEN 2.0
            ELSE 0.0
          END +
          CASE 
            WHEN COALESCE(${documentsPrivate.searchText}, '') ILIKE ${likePattern}
            THEN 1.0
            ELSE 0.0
          END
        )`;
    
    const privateDocs = await db
      .select({
        id: documentsPrivate.id,
        title: documentsPrivate.title,
        searchText: documentsPrivate.searchText, // 添加 searchText 用于提取片段
        createdAt: documentsPrivate.createdAt,
        updatedAt: documentsPrivate.updatedAt,
        isPublic: sql<boolean>`false`,
        permission: sql<string>`'edit'`,
        // 计算相关性分数（标题匹配权重更高）
        relevance: privateRelevanceExpr,
      })
      .from(documentsPrivate)
      .innerJoin(nodesUser, eq(nodesUser.documentId, documentsPrivate.id))
      .where(
        and(
          eq(nodesUser.ownerId, userId),
          or(
            // 标题匹配（使用 LIKE 支持中文）
            sql`COALESCE(${documentsPrivate.title}, '') ILIKE ${likePattern}`,
            // 内容匹配（使用 LIKE 支持中文）
            sql`COALESCE(${documentsPrivate.searchText}, '') ILIKE ${likePattern}`,
            // 全文搜索（作为补充，对英文更有效）
            sql`to_tsvector('simple', COALESCE(${documentsPrivate.title}, '')) @@ ${tsQuery}`,
            sql`to_tsvector('simple', COALESCE(${documentsPrivate.searchText}, '')) @@ ${tsQuery}`
          )
        )
      )
      .orderBy(sql`${privateRelevanceExpr} DESC`, sql`${documentsPrivate.updatedAt} DESC`)
      .limit(limit)
      .offset(offset);

    // 合并结果并按相关性排序
    // 确保 relevance 是数字类型
    const allResults = [...publicDocs, ...privateDocs]
      .map(doc => ({
        ...doc,
        relevance: typeof doc.relevance === 'number' 
          ? doc.relevance 
          : parseFloat(String(doc.relevance || 0)) || 0,
      }))
      .sort((a, b) => {
        // 先按相关性排序
        if (b.relevance !== a.relevance) {
          return b.relevance - a.relevance;
        }
        // 再按更新时间排序
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      })
      .slice(0, limit);

    // 获取总数（用于分页）
    const [publicCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(documentsPublic)
      .innerJoin(
        documentPermissions,
        eq(documentPermissions.documentId, documentsPublic.id)
      )
      .where(
        and(
          eq(documentPermissions.userId, userId),
          or(
            eq(documentPermissions.permission, 'view'),
            eq(documentPermissions.permission, 'edit')
          ),
          or(
            sql`COALESCE(${documentsPublic.title}, '') ILIKE ${likePattern}`,
            sql`COALESCE(${documentsPublic.searchText}, '') ILIKE ${likePattern}`,
            sql`to_tsvector('simple', COALESCE(${documentsPublic.title}, '')) @@ ${tsQuery}`,
            sql`to_tsvector('simple', COALESCE(${documentsPublic.searchText}, '')) @@ ${tsQuery}`
          )
        )
      );

    const [privateCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(documentsPrivate)
      .innerJoin(nodesUser, eq(nodesUser.documentId, documentsPrivate.id))
      .where(
        and(
          eq(nodesUser.ownerId, userId),
          or(
            sql`COALESCE(${documentsPrivate.title}, '') ILIKE ${likePattern}`,
            sql`COALESCE(${documentsPrivate.searchText}, '') ILIKE ${likePattern}`,
            sql`to_tsvector('simple', COALESCE(${documentsPrivate.title}, '')) @@ ${tsQuery}`,
            sql`to_tsvector('simple', COALESCE(${documentsPrivate.searchText}, '')) @@ ${tsQuery}`
          )
        )
      );

    const totalCount = (publicCount?.count || 0) + (privateCount?.count || 0);

    return NextResponse.json({
      success: true,
      data: {
        results: allResults,
        pagination: {
          page,
          limit,
          total: totalCount,
          totalPages: Math.ceil(totalCount / limit),
        },
      },
    });
  } catch (error: any) {
    console.error('Error searching documents:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to search documents' },
      { status: 500 }
    );
  }
}

