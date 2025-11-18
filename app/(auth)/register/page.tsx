"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useActionState, useEffect, useState } from "react";
import { type RegisterActionState, register } from "../actions";

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [isSuccessful, setIsSuccessful] = useState(false);

  const [state, formAction] = useActionState<RegisterActionState, FormData>(
    register,
    {
      status: "idle",
    }
  );

  const { update: updateSession } = useSession();

  useEffect(() => {
    if (state.status === "user_exists") {
      alert("该邮箱已被注册！");
    } else if (state.status === "failed") {
      alert("注册失败，请稍后重试！");
    } else if (state.status === "invalid_data") {
      alert("表单验证失败，请检查输入！");
    } else if (state.status === "success") {
      alert("注册成功！");
      setIsSuccessful(true);
      // 等待 session 更新完成后再重定向
      updateSession().then(() => {
        // 使用 window.location 进行完整页面重定向，确保 session cookie 被正确读取
        window.location.href = "/editor";
      }).catch(() => {
        // 即使更新失败，也尝试重定向（可能 session 已经设置）
        window.location.href = "/editor";
      });
    }
  }, [state.status, updateSession]);

  const handleSubmit = (formData: FormData) => {
    setEmail(formData.get("email") as string);
    formAction(formData);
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
        <form action={handleSubmit} className="flex flex-col gap-4">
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

          <button
            type="submit"
            disabled={isSuccessful}
            className="rounded-md bg-blue-500 px-4 py-2 text-sm font-medium text-white hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          >
            {isSuccessful ? "注册中..." : "注册"}
          </button>

          <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
            已有账号？{" "}
            <Link
              className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
              href="/login"
            >
              立即登录
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

