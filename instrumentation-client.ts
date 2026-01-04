/**
 * Next.js Client Instrumentation Hook
 * 
 * 此文件在客户端最先执行，用于加载 polyfills
 * 参考：https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation-client
 */

// 加载 polyfills（必须在最前面）
import '@/lib/polyfills';

