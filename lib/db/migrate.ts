import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import dotenv from 'dotenv';

// 加载环境变量
dotenv.config();

async function main() {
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
    // 执行迁移
    console.log('Running migrations...');
    await migrate(db, { migrationsFolder: './drizzle' });
    console.log('Migrations completed successfully!');
  } catch (error) {
    console.error('Error during migration:', error);
    process.exit(1);
  } finally {
    // 关闭数据库连接
    await client.end();
  }
}

// 执行迁移
main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});