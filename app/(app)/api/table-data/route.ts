import { Client } from 'pg';
import { NextResponse } from 'next/server';
import dotenv from 'dotenv';

dotenv.config();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const metricIdsParam = searchParams.get('metricIds');
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');
  
  // 使用项目中已有的数据库连接配置
  const { DATABASE_URL } = process.env;
  
  if (!DATABASE_URL) {
    return NextResponse.json({ 
      success: false,
      error: 'DATABASE_URL not found in environment variables' 
    }, { status: 500 });
  }
  
  if (!metricIdsParam) {
    return NextResponse.json({ 
      success: false,
      error: 'Missing metricIds parameter' 
    }, { status: 400 });
  }

  if (!startDate || !endDate) {
    return NextResponse.json({ 
      success: false,
      error: 'Missing startDate or endDate parameter' 
    }, { status: 400 });
  }

  const metricIds = metricIdsParam.split(',').map(id => parseInt(id.trim())).filter(id => !isNaN(id));
  
  if (metricIds.length === 0) {
    return NextResponse.json({ 
      success: false,
      error: 'Invalid metricIds parameter' 
    }, { status: 400 });
  }

  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    
    // 获取所有指标的名称
    const metricNamesResult = await client.query(`
      SELECT id, metric_name
      FROM future_metric_mapping
      WHERE id = ANY($1)
      ORDER BY id
    `, [metricIds]);
    
    const metricNamesMap = new Map<number, string>();
    metricNamesResult.rows.forEach(row => {
      metricNamesMap.set(row.id, row.metric_name);
    });
    
    // 获取所有指标在指定日期范围内的数据
    const dataResult = await client.query(`
      SELECT 
        future_metric_id,
        TO_CHAR(date, 'YYYY-MM-DD') as date,
        value
      FROM future_metric_data
      WHERE future_metric_id = ANY($1)
        AND date >= $2::date
        AND date <= $3::date
      ORDER BY date, future_metric_id
    `, [metricIds, startDate, endDate]);
    
    // 按日期组织数据
    const dataByDate = new Map<string, Map<number, number>>();
    
    dataResult.rows.forEach(row => {
      const date = row.date;
      const metricId = row.future_metric_id;
      const value = parseFloat(row.value);
      
      if (!dataByDate.has(date)) {
        dataByDate.set(date, new Map());
      }
      
      dataByDate.get(date)!.set(metricId, value);
    });
    
    // 获取所有唯一的日期并排序
    const dates = Array.from(dataByDate.keys()).sort();
    
    // 构建返回数据结构
    const tableData = dates.map(date => {
      const row: Record<string, any> = { date };
      const dateData = dataByDate.get(date)!;
      
      // 为每个指标添加值
      metricIds.forEach(metricId => {
        const metricName = metricNamesMap.get(metricId) || `指标${metricId}`;
        row[`metric_${metricId}`] = dateData.get(metricId) ?? null;
        row[`metric_${metricId}_name`] = metricName;
      });
      
      return row;
    });
    
    // 构建指标信息数组
    const metrics = metricIds.map(metricId => ({
      id: metricId,
      name: metricNamesMap.get(metricId) || `指标${metricId}`,
      columnKey: `metric_${metricId}`
    }));
    
    return NextResponse.json({
      success: true,
      data: tableData,
      metrics,
      dateRange: {
        startDate,
        endDate
      }
    });
    
  } catch (error) {
    console.error('Error fetching table data:', error);
    return NextResponse.json({ 
      success: false,
      error: 'Failed to fetch table data' 
    }, { status: 500 });
  } finally {
    await client.end();
  }
}

