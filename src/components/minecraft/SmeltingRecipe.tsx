import React from 'react';
import { ItemSlot, McArrow, McFlame } from './ItemSlot';
import type { SlotInput } from './types';

export interface SmeltingRecipeProps {
  station?: 'furnace' | 'blast_furnace' | 'smoker' | 'campfire';
  title?: string;
  input: SlotInput;
  fuel?: SlotInput;
  output: SlotInput;
  xp?: number;
  cookTimeSeconds?: number;
}

const STATION_LABELS: Record<NonNullable<SmeltingRecipeProps['station']>, string> = {
  furnace: 'Smelting',
  blast_furnace: 'Blasting',
  smoker: 'Smoking',
  campfire: 'Campfire Cooking',
};

export function SmeltingRecipe({
  station = 'furnace',
  title,
  input,
  fuel = ['minecraft:coal', 'minecraft:charcoal'],
  output,
  xp,
  cookTimeSeconds,
}: SmeltingRecipeProps) {
  const showFuel = station !== 'campfire';

  return (
    <div className="mc-gui not-prose my-4">
      <div className="mc-gui-header">
        <span>{title ?? STATION_LABELS[station]}</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
          <ItemSlot input={input} />
          <McFlame lit />
          {showFuel && <ItemSlot input={fuel} />}
        </div>

        <McArrow />

        <ItemSlot input={output} size="lg" />
      </div>

      {(xp !== undefined || cookTimeSeconds !== undefined) && (
        <div className="mc-gui-footer">
          {xp !== undefined && <span className="mc-badge">{xp} XP</span>}
          {cookTimeSeconds !== undefined && <span className="mc-badge">{cookTimeSeconds}s</span>}
        </div>
      )}
    </div>
  );
}