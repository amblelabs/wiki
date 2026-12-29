import React, { useState } from 'react';
import { CraftingRecipe, type CraftingRecipeProps } from './CraftingRecipe';
import { SmeltingRecipe, type SmeltingRecipeProps } from './SmeltingRecipe';
import { CustomCrafterRecipe, type CustomCrafterRecipeProps } from './CustomCrafterRecipe';

export type RecipeEntry =
  | ({ type: 'crafting'; label?: string } & CraftingRecipeProps)
  | ({ type: 'smelting'; label?: string } & SmeltingRecipeProps)
  | ({ type: 'custom'; label?: string } & CustomCrafterRecipeProps);

export function RecipeViewer({ recipes }: { recipes: RecipeEntry[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  if (!recipes.length) return null;

  const current = recipes[activeIndex] ?? recipes[0];

  const getLabel = (r: RecipeEntry) => {
    if (r.label) return r.label;
    if (r.type === 'crafting') return r.shapeless ? 'Shapeless' : 'Crafting';
    if (r.type === 'smelting') return r.title ?? 'Smelting';
    return r.stationName ?? 'Custom Crafter';
  };

  return (
    <div className="not-prose my-5" style={{ display: 'inline-flex', flexDirection: 'column' }}>
      {recipes.length > 1 && (
        <div className="mc-tabs" role="tablist">
          {recipes.map((r, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === activeIndex}
              data-active={i === activeIndex}
              className="mc-tab"
              onClick={() => setActiveIndex(i)}
            >
              {getLabel(r)}
            </button>
          ))}
        </div>
      )}

      {current.type === 'crafting' && <CraftingRecipe {...current} />}
      {current.type === 'smelting' && <SmeltingRecipe {...current} />}
      {current.type === 'custom' && <CustomCrafterRecipe {...current} />}
    </div>
  );
}