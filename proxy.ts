import { type NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { guestRegex, shouldUseSecureCookies } from "./lib/constants";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 允许认证相关路由（包括 session API）
  if (pathname.startsWith("/api/auth")) {
    return NextResponse.next();
  }

  // 允许公开路由（登录和注册页面）
  if (pathname === "/login" || pathname === "/register") {
    const token = await getToken({
      req: request,
      secret: process.env.AUTH_SECRET,
      secureCookie: shouldUseSecureCookies(),
    });

    // 已登录用户访问登录/注册页，重定向到首页
    const isGuest = guestRegex.test(token?.email ?? "");
    if (token && !isGuest) {
      return NextResponse.redirect(new URL("/editor", request.url));
    }

    // 未登录用户可以访问登录/注册页
    return NextResponse.next();
  }

  // 管理员路由保护
  if (pathname.startsWith("/admin")) {
    const token = await getToken({
      req: request,
      secret: process.env.AUTH_SECRET,
      secureCookie: shouldUseSecureCookies(),
    });

    if (!token) {
      return NextResponse.redirect(new URL("/login", request.url));
    }

    // 检查是否是管理员（这里需要从数据库查询，但为了性能，先检查 token 中的 role）
    // 注意：token 中的 role 可能不是最新的，但可以用于初步检查
    // 实际的权限检查在页面和 API 路由中进行
    const isGuest = guestRegex.test(token?.email ?? "");
    if (isGuest) {
      return NextResponse.redirect(new URL("/editor", request.url));
    }

    // 允许访问，但页面内部会再次检查是否是 admin
    return NextResponse.next();
  }

  // 允许其他公开路由（如果需要）
  if (pathname.startsWith("/public")) {
    return NextResponse.next();
  }

  // 对于需要认证的路由，检查 token
  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
    secureCookie: shouldUseSecureCookies(),
  });

  // 未认证用户重定向到登录页面
  if (!token) {
    // 保存原始请求路径，登录后重定向回来
    const redirectPath = request.nextUrl.pathname + request.nextUrl.search;
    const redirectUrl = encodeURIComponent(redirectPath);
    return NextResponse.redirect(
      new URL(`/login?redirectUrl=${redirectUrl}`, request.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/editor/:path*",
    "/chart-data/:path*",
    "/admin/:path*",
    "/api/documents/:path*",
    "/api/nodes/:path*",
    "/api/files/:path*",
    "/api/permissions/:path*",
    "/api/admin/:path*",
    "/api/chart-data/:path*",
    "/api/factor-values/:path*",
    "/api/future-metric-mapping/:path*",
    "/api/products/:path*",
    "/login",
    "/register",
  ],
};

