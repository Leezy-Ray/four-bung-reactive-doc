import { Client } from 'pg';
import { NextResponse } from 'next/server';
import dotenv from 'dotenv';

dotenv.config();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const metricId = searchParams.get('metricId');
  const startYear = searchParams.get('startYear') || '2021';
  const endYear = searchParams.get('endYear') || '2025';
  
  // 使用项目中已有的数据库连接配置
  const { DATABASE_URL } = process.env;
  
  if (!DATABASE_URL) {
    return NextResponse.json({ error: 'DATABASE_URL not found in environment variables' }, { status: 500 });
  }
  
  if (!metricId) {
    return NextResponse.json({ error: 'Missing metricId parameter' }, { status: 400 });
  }

  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    
    // 获取该指标在指定年份范围内的数据
    const dataByYear = await client.query(`
      SELECT 
        EXTRACT(YEAR FROM date) as year,
        EXTRACT(MONTH FROM date) as month,
        EXTRACT(DAY FROM date) as day,
        TO_CHAR(date, 'YYYY-MM-DD') as date,
        value
      FROM future_metric_data
      WHERE future_metric_id = $1
        AND EXTRACT(YEAR FROM date) BETWEEN $2 AND $3
      ORDER BY date;
    `, [metricId, parseInt(startYear), parseInt(endYear)]);
    
    // 按年份分组数据
    const years = [];
    for (let year = parseInt(startYear); year <= parseInt(endYear); year++) {
      years.push(year);
    }
    
    const chartData: Record<string, { dates: string[]; values: number[] }> = {};
    
    for (const year of years) {
      const yearData = dataByYear.rows.filter(row => parseInt(row.year) === year);
      chartData[year] = {
        dates: yearData.map(row => row.date),
        values: yearData.map(row => row.value)
      };
    }
    
    // 获取指标名称
    const metricResult = await client.query(`
      SELECT metric_name
      FROM future_metric_mapping
      WHERE id = $1
    `, [metricId]);
    
    const metricName = metricResult.rows.length > 0 ? metricResult.rows[0].metric_name : 'Unknown Metric';
    
    return NextResponse.json({
      metricId,
      metricName,
      chartData,
      startYear,
      endYear
    });
    
  } catch (error) {
    console.error('Error fetching chart data:', error);
    return NextResponse.json({ error: 'Failed to fetch chart data' }, { status: 500 });
  } finally {
    await client.end();
  }
}