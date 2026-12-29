import generatedTags from '@/data/generated/tags.json';

const TAG_MAP = generatedTags as Record<string, string[]>;

export const MANUAL_TAG_OVERRIDES: Record<string, string[]> = {};

export function resolveTag(tagId: string): string[] {
  const clean = tagId.replace(/^#/, '');
  return MANUAL_TAG_OVERRIDES[clean] ?? TAG_MAP[clean] ?? [`tag:${clean}`];
}