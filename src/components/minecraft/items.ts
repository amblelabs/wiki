import generatedItems from '@/data/generated/items.json';
import type { ItemDefinition } from './types';

export interface ItemProperties {
  maxStackSize?: number;
  maxDamage?: number;
  rarity?: 'common' | 'uncommon' | 'rare' | 'epic';
  fireproof?: boolean;
  nutrition?: number;
  saturation?: number;
}

interface GeneratedItemRecord {
  id: string;
  kind: 'item' | 'block';
  texture?: string;
  block?: ItemDefinition['block'];
  customModel?: boolean;
  tags?: string[];
  properties?: ItemProperties;
}

const GENERATED = generatedItems as unknown as Record<string, GeneratedItemRecord>;

/** Only add wiki-specific overrides here (links, pre-rendered Blockbench icons, extra lore) */
export const ITEM_OVERRIDES: Record<string, Partial<ItemDefinition>> = {
  'minecraft:chest': {
    render: 'chest',
    renderScale: 1.27,
  },
  'ait:artron_fluid_link': {
    href: '/ait/item/components#artron-fluid-link',
  },
  'ait:fabricator': {
    href: '/ait/block/fabricator',
  },
  'ait:zeiton_shard': {
    href: '/ait/item/zeiton',
  },
  'ait:sonic_screwdriver': {
    render:'sonic_screwdriver'
  }
};

export function splitId(id: string): [string, string] {
  if (!id.includes(':')) return ['minecraft', id];
  const idx = id.indexOf(':');
  return [id.slice(0, idx), id.slice(idx + 1)];
}

export function getItemDef(id: string): ItemDefinition {
  const [namespace, itemPath] = splitId(id);
  const gen = GENERATED[id];
  const override = ITEM_OVERRIDES[id];

  const baseName = itemPath.split('/').pop() ?? itemPath;
  const fallbackName = baseName
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  return {
    id,
    name: override?.name ?? fallbackName,
    texture: override?.texture ?? gen?.texture ?? `/textures/${namespace}/item/${itemPath}.png`,
    block: override?.render ? undefined : (override?.block ?? gen?.block),
    render: override?.render,
    rarity: override?.rarity ?? gen?.properties?.rarity,
    href: override?.href ?? (namespace === 'minecraft' ? `https://minecraft.wiki/w/${fallbackName.replace(/ /g, '_')}` : undefined),
    modName: override?.modName ?? (namespace === 'minecraft' ? undefined : namespace.toUpperCase()),
    lore: override?.lore,
    renderScale: override?.renderScale,
  };
}