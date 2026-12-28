import React, { useState } from 'react';
import { getTranslatedItemName } from './lang';
import { getItemDef } from './items';
import { resolveRender } from './renders';
import { IsometricBlock } from './IsometricBlock';
import { localizeHref } from './localize';
import { isCountRange, normalizeSlot, type SlotInput } from './types';
import { useCycleTick } from './useCycleTick';
import { useRecipeLocale, useRecipeRenders } from './RecipeLocaleContext';
import guiData from '@/data/generated/gui.json';

interface ItemSlotProps {
  input?: SlotInput;
  size?: 'md' | 'lg';
  placeholder?: React.ReactNode;
  locale?: string;
}

interface GuiSprite {
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  sheetW: number;
  sheetH: number;
}

const GUI = guiData as {
  furnaceLit?: GuiSprite;
  furnaceUnlit?: GuiSprite;
};

export function ItemSlot({ input, size = 'md', placeholder, locale: localeProp }: ItemSlotProps) {
  const [hovered, setHovered] = useState(false);
  const activeLocale = useRecipeLocale(localeProp);
  const renders = useRecipeRenders();

  const spec = normalizeSlot(input);
  const items = spec ? (Array.isArray(spec.item) ? spec.item : [spec.item]) : [];
  const tick = useCycleTick(items.length > 1);
  const activeId = items.length > 0 ? items[tick % items.length] : null;
  const def = activeId ? getItemDef(activeId) : null;
  const displayName = def ? (getTranslatedItemName(def.id, activeLocale) ?? def.name) : '';

  const optimizedRenderUrl = def
      ? resolveRender(def.id, def.render, renders)
      : undefined;
  
  const imgSrc = optimizedRenderUrl ?? def?.texture;
  const isSmoothRender = Boolean(optimizedRenderUrl);
  const blockSize = size === 'lg' ? 40 : 32;

  const isRange = spec ? isCountRange(spec.count) : false;
  const rangeNode =
    spec && isCountRange(spec.count)
        ? spec.count.min === spec.count.max
          ? `${spec.count.min}`
          : `${spec.count.min}-${spec.count.max}`
        : null;
  
    const countNode =
      rangeNode ?? (typeof spec?.count === 'number' && spec.count > 1 ? String(spec.count) : null);

  const slotClass = [
    'mc-slot',
    size === 'lg' ? 'mc-slot--lg' : '',
    isRange ? 'mc-slot--variable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (!def) {
    return (
      <div className={slotClass} aria-label="Empty slot">
        {placeholder}
      </div>
    );
  }

  const resolvedHref = def.href ? localizeHref(def.href, activeLocale) : undefined;
  const isExternal = resolvedHref ? /^(https?:)?\/\//.test(resolvedHref) : false;

  const content = (
      <>
        {!optimizedRenderUrl && def.block ? (
          <IsometricBlock {...def.block} size={blockSize} alt={displayName} />
        ) : (
          <img
            src={imgSrc}
            alt={displayName}
            className={`mc-slot-img ${isSmoothRender ? 'mc-slot-img--smooth' : ''}`}
            style={def.renderScale ? { transform: `scale(${def.renderScale})` } : undefined}
            loading="lazy"
          />
        )}
        {countNode && (
          <span className={`mc-slot-count ${isRange ? 'mc-slot-count--range' : ''}`}>
            {countNode}
          </span>
        )}
      </>
    );

  return (
      <div
        className={slotClass}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
      >
        {resolvedHref ? (
          <a
            href={resolvedHref}
            className="mc-slot-inner"
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noreferrer' : undefined}
          >
            {content}
          </a>
        ) : (
          <div className="mc-slot-inner" tabIndex={0}>
            {content}
          </div>
        )}

      {hovered && (
        <div className="mc-tooltip" role="tooltip">
          <div className={`mc-tooltip-title mc-rarity-${def.rarity ?? 'common'}`}>
            {displayName}
          </div>

          {spec && isCountRange(spec.count) && (
            <div className="mc-tooltip-range">
              Accepts {spec.count.min}–{spec.count.max} items
            </div>
          )}

          {spec?.note && <div className="mc-tooltip-lore">{spec.note}</div>}

          {def.lore?.map((line, i) => (
            <div key={i} className="mc-tooltip-lore">
              {line}
            </div>
          ))}

          {items.length > 1 && (
            <div className="mc-tooltip-lore">Accepts {items.length} variants</div>
          )}

          {def.modName && <div className="mc-tooltip-mod">{def.modName}</div>}
        </div>
      )}
    </div>
  );
}

/** Pixel-art arrow, furnace flame, and shapeless badge */
export function McArrow() {
  return (
    <svg width="34" height="24" viewBox="0 0 22 15" aria-hidden="true" style={{ imageRendering: 'pixelated' }}>
      <path d="M0 6h14V2h2v2h2v2h2v1h2v1h-2v1h-2v2h-2v2h-2V9H0V6z" fill="#8b8b8b" />
      <path d="M0 6h14V2h1v4H0z" fill="#555555" />
    </svg>
  );
}

export function McFlame({ lit = true, size = 28 }: { lit?: boolean; size?: number }) {
  const sprite = lit ? GUI.furnaceLit : (GUI.furnaceUnlit ?? GUI.furnaceLit);
  if (!sprite) return null;

  const useDimFallback = !lit && !GUI.furnaceUnlit;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${sprite.w} ${sprite.h}`}
      aria-hidden="true"
      style={{
        display: 'block',
        imageRendering: 'pixelated',
        ...(useDimFallback
          ? { filter: 'grayscale(1) brightness(0) opacity(0.35)' }
          : undefined),
      }}
    >
      <image
        href={sprite.src}
        x={-sprite.x}
        y={-sprite.y}
        width={sprite.sheetW}
        height={sprite.sheetH}
        style={{ imageRendering: 'pixelated' }}
      />
    </svg>
  );
}

export function ShapelessIcon() {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      style={{ position: 'relative', display: 'inline-flex', cursor: 'help' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <svg width="18" height="16" viewBox="0 0 18 16" aria-label="Shapeless recipe">
        <path
          d="M1 3h4l3 4 3-4h4V1l3 3-3 3V5h-3L9 8l3 3h3V9l3 3-3 3v-2h-4l-3-4-3 4H1v-2h3l2.5-3L4 5H1V3z"
          fill="#555555"
        />
      </svg>
      {hovered && (
        <div className="mc-tooltip" role="tooltip">
          <div className="mc-tooltip-title">Shapeless Recipe</div>
          <div className="mc-tooltip-lore">Ingredients can be placed in any order.</div>
        </div>
      )}
    </div>
  );
}