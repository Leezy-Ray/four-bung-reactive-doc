"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useState, Suspense } from "react";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // 从 URL 参数中获取重定向地址
  const redirectUrl = searchParams.get("redirectUrl") || "/editor";

  const { update: updateSession } = useSession();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const emailValue = formData.get("email") as string;
    const passwordValue = formData.get("password") as string;

    setEmail(emailValue);

    try {
      // 直接调用 API 路由
      const response = await fetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: emailValue,
          password: passwordValue,
        }),
        credentials: "include", // 重要：包含 cookies
      });

      const result = await response.json();

      if (!result.success) {
        if (response.status === 409) {
          setError("该邮箱已被注册！");
        } else {
          setError("注册失败，请稍后重试！");
        }
        setIsLoading(false);
        return;
      }

      // 注册成功
      alert("注册成功！");
      // 等待 session 更新完成后再重定向
      await updateSession();
      // 使用 window.location 进行完整页面重定向
      window.location.href = redirectUrl;
    } catch (err) {
      console.error("Register error:", err);
      setError("注册失败，请稍后重试！");
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="flex w-full max-w-md flex-col gap-8 overflow-hidden rounded-2xl bg-white p-8 shadow-lg dark:bg-gray-800">
        <div className="flex flex-col items-center justify-center gap-2 text-center">
          <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-50">
            注册
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            创建新账号
          </p>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label
              className="text-sm font-normal text-gray-600 dark:text-gray-400"
              htmlFor="email"
            >
              邮箱地址
            </label>
            <input
              autoComplete="email"
              autoFocus
              className="rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-50"
              defaultValue={email}
              id="email"
              name="email"
              placeholder="user@example.com"
              required
              type="email"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label
              className="text-sm font-normal text-gray-600 dark:text-gray-400"
              htmlFor="password"
            >
              密码（至少6位）
            </label>
            <input
              className="rounded-md border border-gray-300 bg-gray-50 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-50"
              id="password"
              name="password"
              required
              type="password"
              minLength={6}
            />
          </div>

          {error && (
            <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="rounded-md bg-blue-500 px-4 py-2 text-sm font-medium text-white hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          >
            {isLoading ? "注册中..." : "注册"}
          </button>

          <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
            已有账号？{" "}
            <Link
              className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
              href={`/login${redirectUrl !== "/editor" ? `?redirectUrl=${encodeURIComponent(redirectUrl)}` : ""}`}
            >
              立即登录
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={
      <div className="flex h-screen w-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">加载中...</div>
      </div>
    }>
      <RegisterForm />
    </Suspense>
  );
}

