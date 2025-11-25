/**
 * 修复孤儿文档脚本
 * 删除所有没有对应 nodes_user 记录的 documents_private 记录
 * 
 * 运行方式: bun run lib/db/fix-orphaned-documents.ts
 */

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import dotenv from 'dotenv';
import { documentsPrivate, nodesUser, documentResourcesPrivate } from './schema';
import { notInArray, sql, inArray } from 'drizzle-orm';

// 加载环境变量
dotenv.config();

async function fixOrphanedDocuments() {
  const connectionString = process.env.DATABASE_URL;
  
  if (!connectionString) {
    console.error('DATABASE_URL is not set in environment variables');
    process.exit(1);
  }

  const client = postgres(connectionString, { max: 1 });
  const db = drizzle(client);

  try {
    console.log('开始检查孤儿文档...\n');

    // 1. 查找所有有对应 nodes_user 的 documents_private id
    const usedDocumentIds = await db
      .select({ documentId: nodesUser.documentId })
      .from(nodesUser)
      .groupBy(nodesUser.documentId);

    const usedIds = usedDocumentIds.map(r => r.documentId);
    console.log(`找到 ${usedIds.length} 个被 nodes_user 使用的文档 ID`);

    // 2. 查找所有 documents_private 记录
    const allPrivateDocuments = await db
      .select({ id: documentsPrivate.id, title: documentsPrivate.title })
      .from(documentsPrivate);

    console.log(`总共有 ${allPrivateDocuments.length} 个私有文档`);

    // 3. 找出孤儿文档（没有对应 nodes_user 的文档）
    const orphanedDocuments = allPrivateDocuments.filter(
      doc => !usedIds.includes(doc.id)
    );

    console.log(`\n发现 ${orphanedDocuments.length} 个孤儿文档:`);
    orphanedDocuments.forEach((doc, index) => {
      console.log(`  ${index + 1}. ID: ${doc.id}, Title: ${doc.title || '(无标题)'}`);
    });

    if (orphanedDocuments.length === 0) {
      console.log('\n✅ 没有发现孤儿文档，数据库状态正常！');
      return;
    }

    // 4. 确认是否删除
    console.log(`\n⚠️  准备删除 ${orphanedDocuments.length} 个孤儿文档...`);
    console.log('注意：这将同时删除相关的 document_resources_private 记录（级联删除）\n');

    // 5. 使用事务删除孤儿文档
    await db.transaction(async (tx) => {
      const orphanedIds = orphanedDocuments.map(doc => doc.id);

      // 先删除相关的 document_resources_private 记录（虽然级联删除应该会自动处理，但为了安全起见）
      if (orphanedIds.length > 0) {
        const deletedResources = await tx
          .delete(documentResourcesPrivate)
          .where(inArray(documentResourcesPrivate.documentId, orphanedIds));

        console.log(`已删除相关的 document_resources_private 记录`);

        // 删除孤儿文档
        const deletedDocs = await tx
          .delete(documentsPrivate)
          .where(inArray(documentsPrivate.id, orphanedIds));

        console.log(`已删除 ${deletedDocs.length || 0} 个孤儿文档`);
      }
    });

    console.log('\n✅ 修复完成！');

    // 6. 验证修复结果
    const remainingOrphaned = await db
      .select({ id: documentsPrivate.id })
      .from(documentsPrivate)
      .where(
        sql`${documentsPrivate.id} NOT IN (
          SELECT DISTINCT ${nodesUser.documentId} 
          FROM ${nodesUser}
        )`
      );

    if (remainingOrphaned.length === 0) {
      console.log('✅ 验证通过：所有文档都有对应的 nodes_user 记录');
    } else {
      console.log(`⚠️  警告：仍有 ${remainingOrphaned.length} 个孤儿文档未删除`);
    }

    // 7. 显示最终统计
    const finalCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(documentsPrivate);

    const finalNodesCount = await db
      .select({ count: sql<number>`count(*)` })
      .from(nodesUser);

    console.log(`\n最终统计:`);
    console.log(`  documents_private: ${finalCount[0]?.count || 0} 条`);
    console.log(`  nodes_user: ${finalNodesCount[0]?.count || 0} 条`);

  } catch (error) {
    console.error('❌ 修复过程中发生错误:', error);
    throw error;
  } finally {
    await client.end();
  }
}

// 执行修复
fixOrphanedDocuments().catch((err) => {
  console.error('修复失败:', err);
  process.exit(1);
});

