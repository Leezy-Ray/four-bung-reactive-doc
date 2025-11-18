import { NextResponse } from 'next/server';
import { 
  getFactorValuesByFactorAndFutures,
  createFactorValue,
  batchCreateOrUpdateFactorValues,
  deleteFactorValuesByFactorAndFutures
} from '@/lib/db/queries';
import { NewFactorValue } from '@/lib/db/schema';

// GET /api/factor-values - 获取因子值数据
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const factorName = searchParams.get('factorName');
    const futureCodes = searchParams.get('futureCodes')?.split(',') || [];
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    
    // 验证必需字段
    if (!factorName) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Factor name is required' 
        },
        { status: 400 }
      );
    }
    
    // 转换日期参数
    const start = startDate ? new Date(startDate) : undefined;       
    const end = endDate ? new Date(endDate) : undefined;
    
    // 获取因子值数据
    const factorValues = await getFactorValuesByFactorAndFutures(
      factorName,
      futureCodes.length > 0 ? futureCodes : undefined,
      start,
      end
    );
    
    return NextResponse.json({
      success: true,
      data: factorValues
    });
  } catch (error) {
    console.error('Error fetching factor values:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to fetch factor values' 
      },
      { status: 500 }
    );
  }
}

// POST /api/factor-values - 创建因子值数据
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { factorName, futureCode, date, value, batchData } = body;
    
    if (batchData && Array.isArray(batchData)) {
      // 批量创建或更新因子值
      const result = await batchCreateOrUpdateFactorValues(batchData);
      
      return NextResponse.json({
        success: true,
        data: result
      }, { status: 201 });
    } else {
      // 创建单个因子值
      // 验证必需字段
      if (!factorName || !futureCode || !date || value === undefined) {
        return NextResponse.json(
          { 
            success: false, 
            error: 'Factor name, future code, date, and value are required' 
          },
          { status: 400 }
        );
      }
      
      // 这里需要先获取factorId和futureId
      // 为了简化示例，我们假设这些ID已经通过其他方式获取
      // 在实际应用中，您需要实现查找或创建逻辑
      
      // 将日期转换为字符串格式 (YYYY-MM-DD)
      const dateString = new Date(date).toISOString().split('T')[0];
      
      const newFactorValue: NewFactorValue = {
        factorId: 1, // 需要通过查询获取实际ID
        futureId: 1, // 需要通过查询获取实际ID
        date: dateString,
        value: value.toString()
      };
      
      const [factorValue] = await createFactorValue(newFactorValue);
      
      return NextResponse.json({
        success: true,
        data: factorValue
      }, { status: 201 });
    }
  } catch (error) {
    console.error('Error creating factor value:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to create factor value' 
      },
      { status: 500 }
    );
  }
}

// DELETE /api/factor-values - 删除因子值数据
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const factorName = searchParams.get('factorName');
    const futureCodes = searchParams.get('futureCodes')?.split(',') || [];
    
    // 验证必需字段
    if (!factorName || futureCodes.length === 0) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Factor name and future codes are required' 
        },
        { status: 400 }
      );
    }
    
    // 删除因子值数据
    const result = await deleteFactorValuesByFactorAndFutures(factorName, futureCodes);
    
    return NextResponse.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error deleting factor values:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to delete factor values' 
      },
      { status: 500 }
    );
  }
}