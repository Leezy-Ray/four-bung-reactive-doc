import postgres from 'postgres';
import dotenv from 'dotenv';
import { readFileSync } from 'fs';
import { join } from 'path';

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
    // 读取 SQL 文件
    const sqlFile = join(process.cwd(), 'drizzle', '0013_add_search_text.sql');
    const sql = readFileSync(sqlFile, 'utf-8');
    
    console.log('Executing SQL file: 0013_add_search_text.sql');
    
    // 执行 SQL
    await client.unsafe(sql);
    
    console.log('SQL executed successfully!');
  } catch (error: any) {
    console.error('Error executing SQL:', error);
    // 如果是字段已存在的错误，忽略它
    if (error?.message?.includes('already exists') || error?.code === '42701') {
      console.log('Field already exists, skipping...');
    } else {
      process.exit(1);
    }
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

