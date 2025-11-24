import { generateDummyPassword } from "./db/utils";

export const isProductionEnvironment = process.env.NODE_ENV === "production";
export const isDevelopmentEnvironment = process.env.NODE_ENV === "development";
export const isTestEnvironment = Boolean(
  process.env.PLAYWRIGHT_TEST_BASE_URL ||
    process.env.PLAYWRIGHT ||
    process.env.CI_PLAYWRIGHT
);

// 根据 AUTH_URL 判断是否使用 secure cookies
// 如果 AUTH_URL 是 HTTPS，则使用 secure cookies；否则不使用
export function shouldUseSecureCookies(): boolean {
  const authUrl = process.env.AUTH_URL;
  if (!authUrl) {
    // 如果没有设置 AUTH_URL，根据 NODE_ENV 判断
    return isProductionEnvironment;
  }
  try {
    const url = new URL(authUrl);
    return url.protocol === "https:";
  } catch {
    // 如果 URL 解析失败，默认根据 NODE_ENV 判断
    return isProductionEnvironment;
  }
}

export const guestRegex = /^guest-\d+$/;

// 生成虚拟密码（用于防止时序攻击）
export function getDummyPassword() {
  // 返回一个固定长度的哈希值，用于防止时序攻击
  return "$2a$10$dummy.hash.for.timing.attack.prevention.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";
}

