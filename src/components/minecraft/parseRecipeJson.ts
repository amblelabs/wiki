import type { RecipeEntry } from './RecipeViewer';
import { resolveTag } from './tags';
import type { SlotInput, SlotSpec } from './types';

// --- Raw JSON Types ---

export type VanillaIngredient =
  | string
  | { item: string }
  | { tag: string }
  | VanillaIngredient[];

export interface RawItemStack {
  id?: string;
  item?: string;
  count?: number;
  Count?: number;
}

export interface CustomCrafterJson {
  type?: string;
  output: RawItemStack | RawItemStack[];
  inputs: Array<{
    item?: string;
    tag?: string;
    minCount?: number;
    maxCount?: number;
    count?: number;
  }>;
}

export interface VanillaShapedJson {
  type: 'minecraft:crafting_shaped';
  pattern: string[];
  key: Record<string, VanillaIngredient>;
  result: RawItemStack;
}

export interface VanillaShapelessJson {
  type: 'minecraft:crafting_shapeless';
  ingredients: VanillaIngredient[];
  result: RawItemStack;
}

export interface VanillaCookingJson {
  type:
    | 'minecraft:smelting'
    | 'minecraft:blasting'
    | 'minecraft:smoking'
    | 'minecraft:campfire_cooking';
  ingredient: VanillaIngredient;
  result: string | RawItemStack;
  experience?: number;
  cookingtime?: number;
}

export type RawRecipeJson =
  | CustomCrafterJson
  | VanillaShapedJson
  | VanillaShapelessJson
  | VanillaCookingJson;

export interface ParseOptions {
  /** Override display name for your custom crafter (e.g. "Fabricator") */
  customStationName?: string;
  /** Optional tab label override */
  label?: string;
  /** Optional badges or scaling note attached from MDX */
  badges?: string[];
  scalingNote?: string;
}

// --- Helpers ---

function parseStack(raw: string | RawItemStack): SlotSpec {
  if (typeof raw === 'string') {
    return { item: raw };
  }
  const id = raw.id ?? raw.item ?? 'minecraft:barrier';
  const count = raw.count ?? raw.Count ?? 1;
  return count > 1 ? { item: id, count } : { item: id };
}

function parseVanillaIngredient(ing: VanillaIngredient | undefined): SlotInput {
  if (!ing) return null;

  if (typeof ing === 'string') {
    return ing.startsWith('#') ? resolveTag(ing) : ing;
  }

  if (Array.isArray(ing)) {
    const items = ing.flatMap((entry) => {
      const parsed = parseVanillaIngredient(entry);
      if (!parsed) return [];
      if (typeof parsed === 'string') return [parsed];
      if (Array.isArray(parsed)) return parsed;
      return Array.isArray(parsed.item) ? parsed.item : [parsed.item];
    });
    return items.length <= 1 ? (items[0] ?? null) : items;
  }

  if ('item' in ing) return ing.item;
  if ('tag' in ing) return resolveTag(ing.tag);
  return null;
}

function isCustomCrafterJson(json: RawRecipeJson): json is CustomCrafterJson {
  return 'inputs' in json && 'output' in json && Array.isArray(json.inputs);
}

const COOKING_STATION_MAP = {
  'minecraft:smelting': { station: 'furnace', defaultTicks: 200 },
  'minecraft:blasting': { station: 'blast_furnace', defaultTicks: 100 },
  'minecraft:smoking': { station: 'smoker', defaultTicks: 100 },
  'minecraft:campfire_cooking': { station: 'campfire', defaultTicks: 600 },
} as const;

// --- Main Parser ---

export function parseRecipeJson(
  json: RawRecipeJson,
  options: ParseOptions = {}
): RecipeEntry | null {
  // 1. Custom variable-input crafter format
  if (isCustomCrafterJson(json)) {
    const inputs: SlotInput[] = json.inputs.map((entry) => {
      const item: string | string[] = entry.tag
        ? resolveTag(entry.tag)
        : (entry.item ?? 'minecraft:barrier');

      const min = entry.minCount ?? entry.count ?? 1;
      const max = entry.maxCount ?? entry.count ?? min;

      // Only show range styling when min and max actually differ
      if (min !== max) {
        return { item, count: { min, max } };
      }
      return min > 1 ? { item, count: min } : { item };
    });

    const output = Array.isArray(json.output)
      ? json.output.map(parseStack)
      : parseStack(json.output);

    return {
      type: 'custom',
      label: options.label,
      stationName: options.customStationName ?? 'Fabricator',
      inputs,
      output,
      badges: options.badges,
      scalingNote: options.scalingNote,
    };
  }

  // 2. Vanilla Shaped Crafting
  if (json.type === 'minecraft:crafting_shaped') {
    const keyMap: Record<string, SlotInput> = {};
    for (const [symbol, ing] of Object.entries(json.key)) {
      keyMap[symbol] = parseVanillaIngredient(ing);
    }

    return {
      type: 'crafting',
      label: options.label,
      pattern: json.pattern,
      keyMap,
      output: parseStack(json.result),
    };
  }

  // 3. Vanilla Shapeless Crafting
  if (json.type === 'minecraft:crafting_shapeless') {
    return {
      type: 'crafting',
      label: options.label,
      shapeless: true,
      ingredients: json.ingredients.map(parseVanillaIngredient),
      output: parseStack(json.result),
    };
  }

  // 4. Vanilla Smelting / Blasting / Smoking / Campfire
  if (json.type in COOKING_STATION_MAP) {
    const meta = COOKING_STATION_MAP[json.type];
    const ticks = json.cookingtime ?? meta.defaultTicks;

    return {
      type: 'smelting',
      label: options.label,
      station: meta.station,
      input: parseVanillaIngredient(json.ingredient),
      output: parseStack(json.result),
      xp: json.experience,
      cookTimeSeconds: ticks / 20,
    };
  }

  return null;
}

/** Extracts primary output item IDs so we can look up recipes by output item */
export function getOutputItemIds(json: RawRecipeJson): string[] {
  if (isCustomCrafterJson(json)) {
    const list = Array.isArray(json.output) ? json.output : [json.output];
    return list.map((o) => o.id ?? o.item).filter((id): id is string => Boolean(id));
  }
  const res = json.result;
  if (typeof res === 'string') return [res];
  const id = res.id ?? res.item;
  return id ? [id] : [];
}