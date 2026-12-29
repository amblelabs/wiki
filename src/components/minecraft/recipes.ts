import {
  getOutputItemIds,
  parseRecipeJson,
  type ParseOptions,
  type RawRecipeJson,
} from './parseRecipeJson';
import type { RecipeEntry } from './RecipeViewer';

const rawModules: Record<string, RawRecipeJson> = {};
const generatedModules = import.meta.glob<RawRecipeJson>(
  '/src/data/generated/recipes/**/*.json',
  { eager: true, import: 'default' }
);
const manualModules = import.meta.glob<RawRecipeJson>(
  '/src/data/recipes/**/*.json',
  { eager: true, import: 'default' }
);
for (const [p, data] of Object.entries(generatedModules)) {
  rawModules[p.replace(/^\/src\/data\/generated\/recipes\//, '')] = data;
}
for (const [p, data] of Object.entries(manualModules)) {
  rawModules[p.replace(/^\/src\/data\/recipes\//, '')] = data;
}

/** Optional: map subfolder names to station titles */
const FOLDER_STATION_NAMES: Record<string, string> = {
  fabricator: 'Fabricator',
  blueprint: 'Blueprint',
};

const RECIPES_BY_ID: Record<string, { raw: RawRecipeJson; folder?: string }> = {};
const RECIPE_IDS_BY_OUTPUT: Record<string, string[]> = {};

for (const [filePath, raw] of Object.entries(rawModules)) {
  // "/src/data/recipes/fabricator/artron_fluid_link.json" -> "fabricator/artron_fluid_link"
  const recipeId = filePath
    .replace(/^\/src\/data\/recipes\//, '')
    .replace(/\.json$/i, '');

  const firstFolder = recipeId.includes('/') ? recipeId.split('/')[0] : undefined;
  RECIPES_BY_ID[recipeId] = { raw, folder: firstFolder };

  for (const outputId of getOutputItemIds(raw)) {
    RECIPE_IDS_BY_OUTPUT[outputId] ??= [];
    RECIPE_IDS_BY_OUTPUT[outputId].push(recipeId);
  }
}

export function getRecipeById(id: string, options?: ParseOptions): RecipeEntry | null {
  const entry = RECIPES_BY_ID[id];
  if (!entry) return null;

  const inferredStation = entry.folder ? FOLDER_STATION_NAMES[entry.folder] : undefined;
  return parseRecipeJson(entry.raw, {
    customStationName: inferredStation,
    ...options,
  });
}

export function getRecipesForItem(itemId: string, options?: ParseOptions): RecipeEntry[] {
  const ids = RECIPE_IDS_BY_OUTPUT[itemId] ?? [];
  return ids
    .map((id) => getRecipeById(id, options))
    .filter((r): r is RecipeEntry => r !== null);
}