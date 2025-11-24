import { NextRequest, NextResponse } from "next/server";
import { signIn } from "@/app/(auth)/auth";
import { getUser } from "@/lib/db/queries";
import { z } from "zod";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = loginSchema.parse(body);

    // 验证用户凭据
    const user = await getUser(validatedData.email);
    if (!user || !user.password) {
      return NextResponse.json(
        { success: false, error: "Invalid credentials" },
        { status: 401 }
      );
    }

    // 使用 signIn 进行认证（这会设置 session cookie）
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
          return NextResponse.json(
            { success: false, error: "Invalid credentials" },
            { status: 401 }
          );
        }
      } catch {
        // URL 解析失败，继续
      }
    }

    // 确保用户有"我的文档"根节点
    if (user) {
      const { ensureUserMyDocumentsNode } = await import("@/lib/db/queries");
      await ensureUserMyDocumentsNode(user.id);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Login API error:", error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: "Invalid input" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: "Login failed" },
      { status: 500 }
    );
  }
}

