import React from 'react';
import { ItemSlot, McArrow, ShapelessIcon } from './ItemSlot';
import type { SlotInput } from './types';

export interface CraftingRecipeProps {
  title?: string;
  shapeless?: boolean;
  /** Option A: Minecraft JSON style pattern (up to 3 strings of length 1-3) */
  pattern?: string[];
  keyMap?: Record<string, SlotInput>;
  /** Option B: Direct 9-slot array (row-major) */
  grid?: SlotInput[];
  /** Option C: List of inputs for shapeless recipes (auto-placed into 3x3) */
  ingredients?: SlotInput[];
  output: SlotInput;
}

function buildGrid({ pattern, keyMap, grid, ingredients }: CraftingRecipeProps): SlotInput[] {
  if (grid) {
    return Array.from({ length: 9 }, (_, i) => grid[i] ?? null);
  }

  if (pattern && keyMap) {
    const slots: SlotInput[] = Array(9).fill(null);
    pattern.slice(0, 3).forEach((row, r) => {
      for (let c = 0; c < Math.min(row.length, 3); c++) {
        const ch = row[c];
        if (ch !== ' ' && keyMap[ch]) {
          slots[r * 3 + c] = keyMap[ch];
        }
      }
    });
    return slots;
  }

  if (ingredients) {
    return Array.from({ length: 9 }, (_, i) => ingredients[i] ?? null);
  }

  return Array(9).fill(null);
}

export function CraftingRecipe(props: CraftingRecipeProps) {
  const slots = buildGrid(props);
  const title = props.title ?? (props.shapeless ? 'Crafting (Shapeless)' : 'Crafting Table');

  return (
    <div className="mc-gui not-prose my-4">
      <div className="mc-gui-header">
        <span>{title}</span>
        {props.shapeless && <ShapelessIcon />}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 40px)',
            gap: '2px',
          }}
        >
          {slots.map((slot, idx) => (
            <ItemSlot key={idx} input={slot} />
          ))}
        </div>

        <McArrow />

        <ItemSlot input={props.output} size="lg" />
      </div>
    </div>
  );
}