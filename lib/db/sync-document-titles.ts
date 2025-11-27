/**
 * 同步文档标题脚本
 * 
 * 此脚本用于同步以下表中的标题：
 * 1. 公共文档：将 nodes.title 同步到 documents_public.title
 * 2. 私有文档：将 nodes_user.name 同步到 documents_private.title
 * 
 * 运行方式：bun run lib/db/sync-document-titles.ts
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import dotenv from 'dotenv';
import { nodes, documentsPublic, nodesUser, documentsPrivate } from './schema';
import { eq, sql, and, isNotNull, or, isNull, ne } from 'drizzle-orm';

// 加载环境变量
dotenv.config();

async function syncDocumentTitles() {
  // 检查环境变量
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    console.error('DATABASE_URL is not set in environment variables');
    process.exit(1);
  }

  // 创建数据库连接
  const client = postgres(connectionString, { max: 1 });
  const db = drizzle(client);

  try {
    console.log('🔄 开始同步文档标题...\n');

    // ========== 1. 同步公共文档标题 (nodes.title -> documents_public.title) ==========
    console.log('📝 同步公共文档标题 (nodes.title -> documents_public.title)...');
    
    // 查找所有需要同步的公共文档
    const publicDocsToSync = await db
      .select({
        nodeId: nodes.id,
        nodeTitle: nodes.title,
        documentId: nodes.documentId,
        documentTitle: documentsPublic.title,
      })
      .from(nodes)
      .innerJoin(documentsPublic, eq(nodes.documentId, documentsPublic.id))
      .where(
        and(
          isNotNull(nodes.title),
          or(
            isNull(documentsPublic.title),
            ne(nodes.title, documentsPublic.title)
          )
        )
      );

    console.log(`   找到 ${publicDocsToSync.length} 个需要同步的公共文档`);

    let publicUpdated = 0;
    for (const doc of publicDocsToSync) {
      try {
        await db
          .update(documentsPublic)
          .set({
            title: doc.nodeTitle,
            updatedAt: sql`now()`,
          })
          .where(eq(documentsPublic.id, doc.documentId));

        console.log(`   ✅ 文档 ID ${doc.documentId}: "${doc.documentTitle}" -> "${doc.nodeTitle}"`);
        publicUpdated++;
      } catch (error) {
        console.error(`   ❌ 更新文档 ID ${doc.documentId} 失败:`, error);
      }
    }

    console.log(`   ✅ 成功更新 ${publicUpdated} 个公共文档标题\n`);

    // ========== 2. 同步私有文档标题 (nodes_user.name -> documents_private.title) ==========
    console.log('📝 同步私有文档标题 (nodes_user.name -> documents_private.title)...');

    // 查找所有需要同步的私有文档
    const privateDocsToSync = await db
      .select({
        nodeUserId: nodesUser.id,
        nodeUserName: nodesUser.name,
        documentId: nodesUser.documentId,
        documentTitle: documentsPrivate.title,
      })
      .from(nodesUser)
      .innerJoin(documentsPrivate, eq(nodesUser.documentId, documentsPrivate.id))
      .where(
        and(
          isNotNull(nodesUser.name),
          or(
            isNull(documentsPrivate.title),
            ne(nodesUser.name, documentsPrivate.title)
          )
        )
      );

    console.log(`   找到 ${privateDocsToSync.length} 个需要同步的私有文档`);

    let privateUpdated = 0;
    for (const doc of privateDocsToSync) {
      try {
        await db
          .update(documentsPrivate)
          .set({
            title: doc.nodeUserName,
            updatedAt: sql`now()`,
          })
          .where(eq(documentsPrivate.id, doc.documentId));

        console.log(`   ✅ 文档 ID ${doc.documentId}: "${doc.documentTitle}" -> "${doc.nodeUserName}"`);
        privateUpdated++;
      } catch (error) {
        console.error(`   ❌ 更新文档 ID ${doc.documentId} 失败:`, error);
      }
    }

    console.log(`   ✅ 成功更新 ${privateUpdated} 个私有文档标题\n`);

    // ========== 3. 验证同步结果 ==========
    console.log('🔍 验证同步结果...\n');

    // 验证公共文档
    const unsyncedPublic = await db
      .select({
        nodeId: nodes.id,
        nodeTitle: nodes.title,
        documentId: nodes.documentId,
        documentTitle: documentsPublic.title,
      })
      .from(nodes)
      .innerJoin(documentsPublic, eq(nodes.documentId, documentsPublic.id))
      .where(
        and(
          isNotNull(nodes.title),
          isNotNull(documentsPublic.title),
          ne(nodes.title, documentsPublic.title)
        )
      );

    if (unsyncedPublic.length === 0) {
      console.log('   ✅ 所有公共文档标题已同步');
    } else {
      console.log(`   ⚠️  仍有 ${unsyncedPublic.length} 个公共文档标题未同步:`);
      unsyncedPublic.forEach((doc) => {
        console.log(`      - 节点 ID ${doc.nodeId}, 文档 ID ${doc.documentId}: 节点标题="${doc.nodeTitle}", 文档标题="${doc.documentTitle}"`);
      });
    }

    // 验证私有文档
    const unsyncedPrivate = await db
      .select({
        nodeUserId: nodesUser.id,
        nodeUserName: nodesUser.name,
        documentId: nodesUser.documentId,
        documentTitle: documentsPrivate.title,
      })
      .from(nodesUser)
      .innerJoin(documentsPrivate, eq(nodesUser.documentId, documentsPrivate.id))
      .where(
        and(
          isNotNull(nodesUser.name),
          isNotNull(documentsPrivate.title),
          ne(nodesUser.name, documentsPrivate.title)
        )
      );

    if (unsyncedPrivate.length === 0) {
      console.log('   ✅ 所有私有文档标题已同步');
    } else {
      console.log(`   ⚠️  仍有 ${unsyncedPrivate.length} 个私有文档标题未同步:`);
      unsyncedPrivate.forEach((doc) => {
        console.log(`      - 节点 ID ${doc.nodeUserId}, 文档 ID ${doc.documentId}: 节点名称="${doc.nodeUserName}", 文档标题="${doc.documentTitle}"`);
      });
    }

    console.log('\n✨ 标题同步完成！');
    console.log(`   总计：${publicUpdated} 个公共文档，${privateUpdated} 个私有文档`);

  } catch (error) {
    console.error('❌ 同步过程中发生错误:', error);
    process.exit(1);
  } finally {
    // 关闭数据库连接
    await client.end();
  }
}

// 执行同步
syncDocumentTitles().catch((err) => {
  console.error('同步失败:', err);
  process.exit(1);
});

