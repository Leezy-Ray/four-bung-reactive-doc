import type { ContentDelta } from '@/types/content';

/**
 * 检查内容是否为空
 */
export function isContentEmpty(content: ContentDelta | null | undefined): boolean {
  if (!content ||
    !content.ops ||
    content.ops.length === 0 ||
    (content.ops.length === 1 &&
      typeof content.ops[0].insert === 'string' &&
      content.ops[0].insert.trim() === '')) {
    return true;
  }
  return false;
}

