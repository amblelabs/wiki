import React from 'react';
import { ItemSlot, McArrow } from './ItemSlot';
import { type SlotInput } from './types';

export interface CustomCrafterRecipeProps {
  /** Machine display name, e.g. "Alloy Infuser" or "Arc Forge" */
  stationName?: string;
  /** Variable or fixed inputs (e.g. [{ item: 'minecraft:iron_ingot', count: { min: 1, max: 5 } }]) */
  inputs: SlotInput[];
  /** Single output or multiple possible/byproduct outputs */
  output: SlotInput | SlotInput[];
  /** Number of columns in the input grid (defaults to adaptive 1–3) */
  columns?: number;
  /** Pad input grid with empty slots to match your in-game GUI slot count */
  minSlots?: number;
  /** Optional metadata badges (e.g. ["500 FE", "4s"]) */
  badges?: string[];
  /** Explains what changing the input quantity affects */
  scalingNote?: string;
}

export function CustomCrafterRecipe({
  stationName = 'Custom Crafter',
  inputs,
  output,
  columns,
  minSlots = 0,
}: CustomCrafterRecipeProps) {
  const totalSlots = Math.max(inputs.length, minSlots);
  const paddedInputs: SlotInput[] = Array.from({ length: totalSlots }, (_, i) => inputs[i] ?? null);
  const cols = columns ?? Math.min(Math.max(totalSlots, 1), 3);
  const outputs = Array.isArray(output) ? output : [output];

  return (
    <div className="mc-gui not-prose my-4 not-prose">
      <div className="mc-gui-header">
        <span>{stationName}</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${cols}, 40px)`,
            gap: '3px',
          }}
        >
          {paddedInputs.map((slot, idx) => (
            <ItemSlot key={idx} input={slot} />
          ))}
        </div>

        <McArrow />

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {outputs.map((out, idx) => (
            <ItemSlot key={idx} input={out} size="lg" />
          ))}
        </div>
      </div>
    </div>
  );
}