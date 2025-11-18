import { NextResponse } from 'next/server';
import { Client } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

// 定义数据类型
interface FutureMetricMapping {
  id: number;
  metric_name: string;
}

export async function GET() {
  // 使用项目中已有的数据库连接配置
  const { DATABASE_URL } = process.env;
  
  if (!DATABASE_URL) {
    return NextResponse.json({ 
      success: false, 
      error: 'DATABASE_URL not found in environment variables' 
    }, { status: 500 });
  }

  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    
    // 查询 future_metric_mapping 表的数据（仅前两列）
    const result = await client.query<FutureMetricMapping>(`
      SELECT id, metric_name
      FROM future_metric_mapping
      ORDER BY id
    `);
    
    await client.end();
    
    return NextResponse.json({ 
      success: true, 
      data: result.rows 
    });
  } catch (error) {
    console.error('Error fetching future metric mapping data:', error);
    
    // 确保在错误情况下也关闭连接
    try {
      await client.end();
    } catch (closeError) {
      console.error('Error closing database connection:', closeError);
    }
    
    return NextResponse.json({ 
      success: false, 
      error: 'Failed to fetch future metric mapping data' 
    }, { status: 500 });
  }
}