import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import dotenv from 'dotenv';
import { 
  futureData, 
  factorNames, 
  factorValues 
} from './schema';
import { 
  createFutureData, 
  createFactorName, 
  createFactorValue 
} from './queries';

// 加载环境变量
dotenv.config();

async function seed() {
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
    console.log('Seeding database...');
    
    // 插入示例期货数据
    console.log('Inserting sample future data...');
    const sampleFutures = [
      { futureCode: 'RB2310', futureName: '螺纹钢2310' },
      { futureCode: 'RB2311', futureName: '螺纹钢2311' },
      { futureCode: 'RB2312', futureName: '螺纹钢2312' },
      { futureCode: 'HC2310', futureName: '热轧卷板2310' },
      { futureCode: 'HC2311', futureName: '热轧卷板2311' },
    ];
    
    const futureRecords = [];
    for (const future of sampleFutures) {
      const [record] = await createFutureData(future);
      futureRecords.push(record);
      console.log(`Created future: ${record.futureCode}`);
    }
    
    // 插入示例因子名称
    console.log('Inserting sample factor names...');
    const sampleFactors = [
      { factorName: 'close_price', description: '收盘价' },
      { factorName: 'volume', description: '成交量' },
      { factorName: 'open_interest', description: '持仓量' },
      { factorName: 'return_rate', description: '收益率' },
    ];
    
    const factorRecords = [];
    for (const factor of sampleFactors) {
      const [record] = await createFactorName(factor);
      factorRecords.push(record);
      console.log(`Created factor: ${record.factorName}`);
    }
    
    // 插入示例因子值
    console.log('Inserting sample factor values...');
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const sampleValues = [];
    for (const future of futureRecords) {
      for (const factor of factorRecords) {
        // 为每个期货和因子组合创建两个日期的数据
        sampleValues.push({
          factorId: factor.id,
          futureId: future.id,
          date: today.toISOString().split('T')[0], // 转换为 YYYY-MM-DD 格式的字符串
          value: (Math.random() * 100).toString(),
        });
        
        sampleValues.push({
          factorId: factor.id,
          futureId: future.id,
          date: yesterday.toISOString().split('T')[0], // 转换为 YYYY-MM-DD 格式的字符串
          value: (Math.random() * 100).toString(),
        });
      }
    }
    
    for (const value of sampleValues) {
      const [record] = await createFactorValue(value);
      // 确保日期是Date对象后再调用toISOString方法
      const dateObj = new Date(record.date);
      console.log(`Created factor value: ${record.factorId}-${record.
futureId}-${dateObj.toISOString().split('T')[0]}`);
    }
    
    console.log('Database seeding completed successfully!');
  } catch (error) {
    console.error('Error during seeding:', error);
    process.exit(1);
  } finally {
    // 关闭数据库连接
    await client.end();
  }
}

// 执行种子脚本
seed().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});