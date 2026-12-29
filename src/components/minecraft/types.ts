import type { BlockTextures } from './IsometricBlock';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic';

export interface ItemDefinition {
  id: string;
  name: string;
  texture?: string;
  block?: BlockTextures;
  render?: string;
  href?: string;
  rarity?: ItemRarity;
  modName?: string;
  lore?: string[];
  renderScale?: number;
}

export interface CountRange {
  min: number;
  max: number;
}

export interface SlotSpec {
  /** Single item ID or multiple item IDs (cycles like minecraft.wiki tags) */
  item: string | string[];
  /** Fixed stack size (e.g. 4) or variable range (e.g. { min: 1, max: 5 }) */
  count?: number | CountRange;
  /** Optional custom tooltip note for this specific slot */
  note?: string;
}

/** Shorthand: pass an item ID, array of cycling IDs, full SlotSpec, or null/undefined for empty */
export type SlotInput = string | string[] | SlotSpec | null | undefined;

export function normalizeSlot(input: SlotInput): SlotSpec | null {
  if (!input) return null;
  if (typeof input === 'string' || Array.isArray(input)) {
    return { item: input };
  }
  return input;
}

export function isCountRange(count?: number | CountRange): count is CountRange {
  return typeof count === 'object' && count !== null && 'min' in count && 'max' in count;
}