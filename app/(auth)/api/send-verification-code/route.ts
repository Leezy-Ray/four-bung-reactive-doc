import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createVerificationCode } from "@/lib/db/queries";
import { sendVerificationCode } from "@/lib/email";
import { getUser } from "@/lib/db/queries";

const sendCodeSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = sendCodeSchema.parse(body);

    // 检查用户是否已存在
    try {
      const existingUser = await getUser(validatedData.email);
      if (existingUser) {
        return NextResponse.json(
          { success: false, error: "该邮箱已被注册" },
          { status: 409 }
        );
      }
    } catch (dbError) {
      console.error("Database error when checking user:", dbError);
      return NextResponse.json(
        { success: false, error: "数据库连接失败，请稍后重试" },
        { status: 500 }
      );
    }

    // 创建验证码
    let code: string;
    try {
      code = await createVerificationCode(validatedData.email);
    } catch (dbError) {
      console.error("Database error when creating verification code:", dbError);
      // 检查是否是表不存在错误
      if (dbError instanceof Error && dbError.message.includes("does not exist")) {
        return NextResponse.json(
          { success: false, error: "数据库表未创建，请先运行数据库迁移" },
          { status: 500 }
        );
      }
      return NextResponse.json(
        { success: false, error: "创建验证码失败，请稍后重试" },
        { status: 500 }
      );
    }

    // 发送验证码邮件
    try {
      await sendVerificationCode(validatedData.email, code);
    } catch (emailError) {
      console.error("Failed to send verification code email:", emailError);
      
      // 检查是否是配置问题
      if (emailError instanceof Error) {
        if (emailError.message.includes("SMTP configuration is missing")) {
          // 开发环境：如果 SMTP 未配置，返回验证码（仅用于开发测试）
          if (process.env.NODE_ENV === "development") {
            console.warn("⚠️  SMTP 未配置，开发模式下返回验证码:", code);
            return NextResponse.json({
              success: true,
              message: `开发模式：验证码为 ${code}（请配置 SMTP 以发送真实邮件）`,
              devCode: code, // 仅在开发环境返回
            });
          }
          return NextResponse.json(
            { success: false, error: "邮件服务未配置，请联系管理员" },
            { status: 500 }
          );
        }
        if (emailError.message.includes("Invalid login") || emailError.message.includes("authentication")) {
          return NextResponse.json(
            { success: false, error: "邮件服务认证失败，请检查 SMTP 配置" },
            { status: 500 }
          );
        }
      }
      
      // 开发环境显示详细错误
      const errorMsg = process.env.NODE_ENV === "development"
        ? `发送验证码失败: ${emailError instanceof Error ? emailError.message : "未知错误"}`
        : "发送验证码失败，请稍后重试";
      
      return NextResponse.json(
        { success: false, error: errorMsg },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "验证码已发送到您的邮箱",
    });
  } catch (error) {
    console.error("Send verification code API error:", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: error.issues?.[0]?.message || "输入格式错误" },
        { status: 400 }
      );
    }
    // 返回更详细的错误信息（开发环境）
    const errorMessage = error instanceof Error ? error.message : "未知错误";
    return NextResponse.json(
      { 
        success: false, 
        error: process.env.NODE_ENV === "development" 
          ? `发送验证码失败: ${errorMessage}` 
          : "发送验证码失败，请稍后重试"
      },
      { status: 500 }
    );
  }
}

