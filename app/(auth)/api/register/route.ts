import { NextRequest, NextResponse } from "next/server";
import { signIn } from "@/app/(auth)/auth";
import { createUser, getUser } from "@/lib/db/queries";
import { z } from "zod";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = registerSchema.parse(body);

    // 检查用户是否已存在
    const existingUser = await getUser(validatedData.email);
    if (existingUser) {
      return NextResponse.json(
        { success: false, error: "User already exists" },
        { status: 409 }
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
        { success: false, error: "Invalid input" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: "Registration failed" },
      { status: 500 }
    );
  }
}

