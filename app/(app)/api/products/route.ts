import { NextResponse } from 'next/server';
import { 
  getAllFutureData, 
  getFutureDataByCode, 
  createFutureData,
  getAllFactorNames,
  getFactorNameByName,
  createFactorName,
  getFactorValuesByFactorAndFutures
} from '@/lib/db/queries';

// GET /api/products - 获取期货数据列表
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'futures';
    
    if (type === 'futures') {
      // 获取期货数据列表
      const futures = await getAllFutureData();
      
      return NextResponse.json({
        success: true,
        data: futures
      });
    } else if (type === 'factors') {
      // 获取因子名称列表
      const factors = await getAllFactorNames();
      
      return NextResponse.json({
        success: true,
        data: factors
      });
    } else {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Invalid type parameter. Use "futures" or "factors".' 
        },
        { status: 400 }
      );
    }
  } catch (error) {
    console.error('Error fetching data:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to fetch data' 
      },
      { status: 500 }
    );
  }
}

// POST /api/products - 创建新期货或因子
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { type, data } = body;
    
    // 验证必需字段
    if (!type || !data) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Type and data are required' 
        },
        { status: 400 }
      );
    }
    
    if (type === 'future') {
      // 验证期货数据必需字段
      if (!data.futureCode) {
        return NextResponse.json(
          { 
            success: false, 
            error: 'Future code is required' 
          },
          { status: 400 }
        );
      }
      
      const [future] = await createFutureData(data);
      
      return NextResponse.json({
        success: true,
        data: future
      }, { status: 201 });
    } else if (type === 'factor') {
      // 验证因子数据必需字段
      if (!data.factorName) {
        return NextResponse.json(
          { 
            success: false, 
            error: 'Factor name is required' 
          },
          { status: 400 }
        );
      }
      
      const [factor] = await createFactorName(data);
      
      return NextResponse.json({
        success: true,
        data: factor
      }, { status: 201 });
    } else {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Invalid type. Use "future" or "factor".' 
        },
        { status: 400 }
      );
    }
  } catch (error) {
    console.error('Error creating data:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to create data' 
      },
      { status: 500 }
    );
  }
}