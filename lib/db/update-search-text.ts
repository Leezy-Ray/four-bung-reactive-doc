import postgres from 'postgres';
import dotenv from 'dotenv';

// 加载环境变量
dotenv.config();

async function main() {
  const connectionString = process.env.DATABASE_URL;
  
  if (!connectionString) {
    console.error('DATABASE_URL is not set in environment variables');
    process.exit(1);
  }

  // 创建数据库连接
  const client = postgres(connectionString, { max: 1 });

  try {
    console.log('开始更新现有文档的 search_text...');
    
    // 更新公共文档的 search_text
    const publicResult = await client.unsafe(`
      UPDATE "documents_public" 
      SET "search_text" = extract_text_from_delta("content") 
      WHERE "search_text" IS NULL OR "search_text" = '';
    `);
    console.log(`已更新 ${publicResult.count || 0} 个公共文档的 search_text`);
    
    // 更新私有文档的 search_text
    const privateResult = await client.unsafe(`
      UPDATE "documents_private" 
      SET "search_text" = extract_text_from_delta("content") 
      WHERE "search_text" IS NULL OR "search_text" = '';
    `);
    console.log(`已更新 ${privateResult.count || 0} 个私有文档的 search_text`);
    
    console.log('更新完成！');
  } catch (error: any) {
    console.error('Error updating search_text:', error);
    process.exit(1);
  } finally {
    // 关闭数据库连接
    await client.end();
  }
}

// 执行
main().catch((err) => {
  console.error('Script failed:', err);
  process.exit(1);
});

