import React from 'react';
import { ItemSlot, McArrow } from './ItemSlot';
import { getItemDef } from './items';
import { isCountRange, normalizeSlot, type SlotInput } from './types';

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
  badges,
  scalingNote,
}: CustomCrafterRecipeProps) {
  const totalSlots = Math.max(inputs.length, minSlots);
  const paddedInputs: SlotInput[] = Array.from({ length: totalSlots }, (_, i) => inputs[i] ?? null);
  const cols = columns ?? Math.min(Math.max(totalSlots, 1), 3);
  const outputs = Array.isArray(output) ? output : [output];

  // Build readable range chips for any variable inputs
  const rangeSummaries = inputs
    .map((raw) => normalizeSlot(raw))
    .filter((s): s is NonNullable<typeof s> => Boolean(s && isCountRange(s.count)))
    .map((s) => {
      const firstId = Array.isArray(s.item) ? s.item[0] : s.item;
      const name = getItemDef(firstId).name;
      const range = s.count as { min: number; max: number };
      return `${range.min}-${range.max} ${name}`;
    });

  return (
    <div className="mc-gui not-prose my-4 not-prose">
      <div className="mc-gui-header">
        <span>{stationName}</span>
        {rangeSummaries.length > 0 && (
          <span style={{ fontSize: '10px', opacity: 0.8 }}>Variable Input</span>
        )}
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

      {(rangeSummaries.length > 0 || scalingNote || (badges && badges.length > 0)) && (
        <div className="mc-gui-footer">
          {rangeSummaries.map((text, idx) => (
            <span key={idx} className="mc-badge">
              {text}
            </span>
          ))}
          {badges?.map((b, idx) => (
            <span key={`b-${idx}`} className="mc-badge">
              {b}
            </span>
          ))}
          {scalingNote && (
            <div style={{ width: '100%', fontSize: '11px', color: '#2f2f2f', marginTop: '2px' }}>
              {scalingNote}
            </div>
          )}
        </div>
      )}
    </div>
  );
}