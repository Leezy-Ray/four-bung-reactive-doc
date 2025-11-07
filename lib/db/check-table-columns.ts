import { Client } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

async function checkTableColumns() {
  console.log('Checking table columns...');
  
  // 使用项目中已有的数据库连接配置
  const { DATABASE_URL } = process.env;
  
  if (!DATABASE_URL) {
    console.error('DATABASE_URL not found in environment variables');
    return;
  }

  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('Connected to database successfully!');

    // 查询 future_metric_data 表的结构
    const structureResult = await client.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'future_metric_data'
      ORDER BY ordinal_position;
    `);
    
    console.log('\nTable structure for future_metric_data:');
    console.table(structureResult.rows);
    
  } catch (error) {
    console.error('Error checking table columns:', error);
  } finally {
    await client.end();
    console.log('Database connection closed.');
  }
}

// Run the test
checkTableColumns().catch(console.error);