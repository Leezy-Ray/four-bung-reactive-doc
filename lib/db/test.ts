import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import dotenv from 'dotenv';
import { 
  futureData, 
  factorNames, 
  factorValues 
} from './schema';
import { 
  getAllFutureData, 
  getAllFactorNames, 
  getFactorValuesByFactorAndFutures 
} from './queries';

// 加载环境变量
dotenv.config();

async function testConnection() {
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
    console.log('Testing database connection...');
    
    // 测试查询期货数据
    console.log('Fetching all future data...');
    const futures = await getAllFutureData();
    console.log(`Found ${futures.length} futures in database`);
    if (futures.length > 0) {
      console.log('Sample future:', futures[0]);
    }
    
    // 测试查询因子名称
    console.log('Fetching all factor names...');
    const factors = await getAllFactorNames();
    console.log(`Found ${factors.length} factors in database`);
    if (factors.length > 0) {
      console.log('Sample factor:', factors[0]);
    }
    
    // 如果有数据，测试查询因子值
    if (factors.length > 0 && futures.length > 0) {
      console.log('Fetching factor values...');
      const factorValues = await getFactorValuesByFactorAndFutures(
        factors[0].factorName,
        [futures[0].futureCode]
      );
      console.log(`Found ${factorValues.length} factor values`);
      if (factorValues.length > 0) {
        console.log('Sample factor value:', factorValues[0]);
      }
    }
    
    console.log('Database connection test completed successfully!');
  } catch (error) {
    console.error('Error during database test:', error);
    process.exit(1);
  } finally {
    // 关闭数据库连接
    await client.end();
  }
}

// 执行测试
testConnection().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});