import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { signIn } from "@/app/(auth)/auth";
import { shouldUseSecureCookies } from "@/lib/constants";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  let redirectUrl = searchParams.get("redirectUrl") || "/editor";

  // 如果 redirectUrl 是完整 URL，提取路径部分
  try {
    const url = new URL(redirectUrl);
    redirectUrl = url.pathname + url.search;
  } catch {
    // 如果不是完整 URL，直接使用（已经是路径）
    // 确保以 / 开头
    if (!redirectUrl.startsWith("/")) {
      redirectUrl = "/" + redirectUrl;
    }
  }

  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
    secureCookie: shouldUseSecureCookies(),
  });

  if (token) {
    return NextResponse.redirect(new URL(redirectUrl, request.url));
  }

  return signIn("guest", { redirect: true, redirectTo: redirectUrl });
}

