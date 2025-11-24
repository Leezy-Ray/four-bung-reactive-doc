"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { signIn } from "./auth";

const authFormSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export type LoginActionState = {
  status: "idle" | "in_progress" | "success" | "failed" | "invalid_data";
};

export const login = async (
  _: LoginActionState,
  formData: FormData
): Promise<LoginActionState> => {
  try {
    // 获取请求头（这会在请求上下文中工作）
    const headersList = await headers();
    
    const validatedData = authFormSchema.parse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    // 现在 signIn 可以访问请求上下文了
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
            return { status: "failed" };
          }
        } catch {
          // URL 解析失败，继续
        }
      } else if (result && typeof result === "object" && "error" in result) {
        return { status: "failed" };
      }

      // 登录成功后，确保用户有"我的文档"根节点
      const { getUser, ensureUserMyDocumentsNode } = await import("@/lib/db/queries");
      const user = await getUser(validatedData.email);
      if (user) {
        await ensureUserMyDocumentsNode(user.id);
      }

      return { status: "success" };
    } catch (signInError: any) {
      console.error("SignIn error:", signInError);
      // 检查是否是 headers 错误
      if (signInError?.message?.includes("headers") || 
          signInError?.message?.includes("request scope")) {
        // 如果还是 headers 错误，说明需要不同的方法
        // 返回失败，让客户端直接调用 API
        return { status: "failed" };
      }
      return { status: "failed" };
    }
  } catch (error) {
    console.error("Login error:", error);
    if (error instanceof z.ZodError) {
      return { status: "invalid_data" };
    }

    return { status: "failed" };
  }
};

export type RegisterActionState = {
  status:
    | "idle"
    | "in_progress"
    | "success"
    | "failed"
    | "user_exists"
    | "invalid_data";
};

export const register = async (
  _: RegisterActionState,
  formData: FormData
): Promise<RegisterActionState> => {
  try {
    // 获取请求头（这会在请求上下文中工作）
    const headersList = await headers();
    
    const validatedData = authFormSchema.parse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    const { getUser, createUser, ensureUserMyDocumentsNode } = await import("@/lib/db/queries");

    // 检查用户是否已存在
    const existingUser = await getUser(validatedData.email);
    if (existingUser) {
      return { status: "user_exists" } as RegisterActionState;
    }

    // 创建新用户
    const newUser = await createUser(validatedData.email, validatedData.password);
    
    if (!newUser) {
      return { status: "failed" };
    }
    
    // 为新用户创建"我的文档"根节点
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
            return { status: "success" };
          }
        } catch {
          // URL 解析失败，继续
        }
      } else if (result && typeof result === "object" && "error" in result) {
        // 即使登录失败，用户已经创建成功
        return { status: "success" };
      }
    } catch (signInError: any) {
      console.error("SignIn after register error:", signInError);
      // 即使登录失败，用户已经创建成功
      return { status: "success" };
    }

    return { status: "success" };
  } catch (error) {
    console.error("Register error:", error);
    if (error instanceof z.ZodError) {
      return { status: "invalid_data" };
    }

    return { status: "failed" };
  }
};

