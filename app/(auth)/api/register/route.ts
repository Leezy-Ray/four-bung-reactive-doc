import { NextRequest, NextResponse } from "next/server";
import { signIn } from "@/app/(auth)/auth";
import { createUser, getUser, verifyCode } from "@/lib/db/queries";
import { z } from "zod";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  verificationCode: z.string().length(6, "验证码必须是6位数字"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = registerSchema.parse(body);

    // 检查用户是否已存在
    const existingUser = await getUser(validatedData.email);
    if (existingUser) {
      return NextResponse.json(
        { success: false, error: "该邮箱已被注册" },
        { status: 409 }
      );
    }

    // 验证验证码
    const isValidCode = await verifyCode(
      validatedData.email,
      validatedData.verificationCode
    );
    if (!isValidCode) {
      return NextResponse.json(
        { success: false, error: "验证码无效或已过期" },
        { status: 400 }
      );
    }

    // 创建新用户
    const newUser = await createUser(validatedData.email, validatedData.password);
    
    if (!newUser) {
      return NextResponse.json(
        { success: false, error: "Failed to create user" },
        { status: 500 }
      );
    }
    
    // 为新用户创建"我的文档"根节点
    const { ensureUserMyDocumentsNode } = await import("@/lib/db/queries");
    await ensureUserMyDocumentsNode(newUser.id);
    
    // 注册后自动登录
    try {
      const result = await signIn("credentials", {
        email: validatedData.email,
        password: validatedData.password,
        redirect: false,
      });

      // 检查 signIn 结果
      if (typeof result === "string") {
        try {
          const url = new URL(result, "http://localhost");
          if (url.searchParams.has("error")) {
            // 即使登录失败，用户已经创建成功
            return NextResponse.json({ 
              success: true, 
              message: "User created successfully. Please login." 
            });
          }
        } catch {
          // URL 解析失败，继续
        }
      }
    } catch (signInError) {
      // 即使登录失败，用户已经创建成功
      console.error("SignIn after register error:", signInError);
      return NextResponse.json({ 
        success: true, 
        message: "User created successfully. Please login." 
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Register API error:", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: error.errors[0]?.message || "输入格式错误" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: "注册失败" },
      { status: 500 }
    );
  }
}

