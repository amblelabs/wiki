import React from 'react';
import { parseRecipeJson, type RawRecipeJson } from './parseRecipeJson';
import { getRecipeById, getRecipesForItem } from './recipes';
import { RecipeViewer, type RecipeEntry } from './RecipeViewer';

export interface RecipeProps {
  /** Single recipe file path under src/data/recipes/ (without .json) */
  id?: string;
  /** Multiple recipe file paths (renders tabbed RecipeViewer) */
  ids?: string[];
  /** Auto-discover all recipes whose output matches this item ID */
  forItem?: string;
  /** Pass one or more raw recipe JSON objects directly */
  data?: RawRecipeJson | RawRecipeJson[];
  /** Override the custom crafter's title */
  stationName?: string;
  /** Optional footer metadata for custom recipes */
  badges?: string[];
  scalingNote?: string;
}

export function Recipe({
  id,
  ids,
  forItem,
  data,
  stationName,
  badges,
  scalingNote,
}: RecipeProps) {
  const opts = { customStationName: stationName, badges, scalingNote };
  const resolved: RecipeEntry[] = [];

  if (forItem) {
    resolved.push(...getRecipesForItem(forItem, opts));
  }

  if (id) {
    const r = getRecipeById(id, opts);
    if (r) resolved.push(r);
  }

  if (ids) {
    for (const recipeId of ids) {
      const r = getRecipeById(recipeId, opts);
      if (r) resolved.push(r);
    }
  }

  if (data) {
    const list = Array.isArray(data) ? data : [data];
    for (const raw of list) {
      const r = parseRecipeJson(raw, opts);
      if (r) resolved.push(r);
    }
  }

  if (resolved.length === 0) {
    return (
      <div className="mc-gui not-prose my-4" style={{ fontSize: '12px' }}>
        Recipe not found: <code>{forItem ?? id ?? ids?.join(', ') ?? 'inline'}</code>
      </div>
    );
  }

  return <RecipeViewer recipes={resolved} />;
}