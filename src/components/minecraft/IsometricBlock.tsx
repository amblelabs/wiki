import React, { useId } from 'react';

export type BlockProjection = 'dimetric' | 'isometric';

export interface DimetricFace {
  tex: string;
  uv: [number, number, number, number];
  tinted?: boolean;
}

export interface DimetricElement {
  from: [number, number, number];
  to: [number, number, number];
  faces: {
    up?: DimetricFace;
    east?: DimetricFace;  // Front-left in MC GUI [30°, 225°]
    north?: DimetricFace; // Front-right in MC GUI [30°, 225°]
  };
}

export interface BlockTextures {
  /** 'dimetric' matches Minecraft's exact [30°, 45°] GUI/wiki 2:1 projection (default) */
  projection?: BlockProjection;
  /** 'cube' (16×16×16) or 'pane' (16×16×2 thin glass pane / iron bars) */
  shape?: 'cube' | 'pane';
  /** Disables face seam overlap so semi-transparent textures don't double-blend */
  translucent?: boolean;
  /** Use the same texture on all faces */
  all?: string;
  /** Top face texture (for panes, pass your `*_pane_top.png` rim texture) */
  top?: string;
  /** Left visible face (for panes, this is the broad 16×16 face) */
  left?: string;
  /** Right visible face (for panes, defaults to `top` rim texture) */
  right?: string;
  /** Convenience alias for machine/directional blocks */
  front?: string;
  /** Convenience alias for side faces */
  side?: string;
  /** Which face `front` maps to on cubes (defaults to `'left'`) */
  frontSide?: 'left' | 'right';
  /** Optional hex tint applied to all faces (e.g. '#7cbd6b') */
  tint?: string;
  topTint?: string;
  leftTint?: string;
  rightTint?: string;
  /** Extracted Minecraft model cuboid elements (slabs, stairs, carpets, cubes, etc.) */
  elements?: DimetricElement[];
}

export interface IsometricBlockProps extends BlockTextures {
  size?: number;
  alt?: string;
  className?: string;
}

const CX = 50;
const FIT_HEIGHT = 92; // Fits cleanly in 100×100 viewBox with 4px vertical margin

function createGeometry(A: number, B: number, H: number) {
  const topY = 50 - (2 * B + H) / 2;
  const hexClipPath = [
    `M ${CX} ${topY}`,
    `L ${CX + A} ${topY + B}`,
    `L ${CX + A} ${topY + B + H}`,
    `L ${CX} ${topY + 2 * B + H}`,
    `L ${CX - A} ${topY + B + H}`,
    `L ${CX - A} ${topY + B}`,
    'Z',
  ].join(' ');

  return {
    A,
    B,
    H,
    topY,
    UX: A / 16,
    UY: B / 16,
    VY: H / 16,
    hexClipPath,
  };
}

// Minecraft GUI dimetric: Yaw 45°, Pitch 30°
const DIMETRIC_L = FIT_HEIGHT / (Math.SQRT2 / 2 + Math.sqrt(3) / 2);
const DIMETRIC_A = DIMETRIC_L * (Math.SQRT2 / 2);

const PROJECTIONS = {
  dimetric: createGeometry(
    DIMETRIC_A,
    DIMETRIC_A / 2,
    DIMETRIC_L * (Math.sqrt(3) / 2)
  ),
  isometric: createGeometry(46 * (Math.sqrt(3) / 2), 23, 46),
} as const;

function hexToRgbNormalized(hex?: string): [number, number, number] {
  if (!hex) return [1, 1, 1];
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return [1, 1, 1];

  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ];
}

function FaceFilter({ id, shade, tint }: { id: string; shade: number; tint?: string }) {
  const [r, g, b] = hexToRgbNormalized(tint);
  return (
    <filter id={id} colorInterpolationFilters="sRGB">
      <feComponentTransfer>
        <feFuncR type="linear" slope={r * shade} />
        <feFuncG type="linear" slope={g * shade} />
        <feFuncB type="linear" slope={b * shade} />
      </feComponentTransfer>
    </filter>
  );
}

function sortElementsBackToFront(elements: DimetricElement[]): DimetricElement[] {
  const n = elements.length;
  if (n <= 1) return elements;

  const after: number[][] = Array.from({ length: n }, () => []);
  const indeg = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i++) {
    const a = elements[i];
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const b = elements[j];
      const aBehindB = a.to[0] <= b.from[0] || a.to[1] <= b.from[1] || a.from[2] >= b.to[2];
      if (aBehindB) {
        after[i].push(j);
        indeg[j]++;
      }
    }
  }

  const depth = (e: DimetricElement) =>
    e.from[0] + e.to[0] + (e.from[1] + e.to[1]) + (32 - e.from[2] - e.to[2]);

  const queue = elements
    .map((_, i) => i)
    .filter((i) => indeg[i] === 0)
    .sort((a, b) => depth(elements[a]) - depth(elements[b]));

  const order: DimetricElement[] = [];
  const visited = new Set<number>();

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    order.push(elements[cur]);

    for (const next of after[cur]) {
      indeg[next]--;
      if (indeg[next] === 0) {
        queue.push(next);
        queue.sort((a, b) => depth(elements[a]) - depth(elements[b]));
      }
    }
  }

  if (order.length < n) {
    elements.forEach((el, i) => {
      if (!visited.has(i)) order.push(el);
    });
  }

  return order;
}

function UvFace({
  clipId,
  transform,
  width,
  height,
  face,
  filterId,
}: {
  clipId: string;
  transform: string;
  width: number;
  height: number;
  face: DimetricFace;
  filterId?: string;
}) {
  const [u1, v1, u2, v2] = face.uv;
  const du = u2 - u1;
  const dv = v2 - v1;
  if (width <= 0 || height <= 0 || du === 0 || dv === 0) return null;

  const sx = width / du;
  const sy = height / dv;

  return (
    <g transform={transform} filter={filterId ? `url(#${filterId})` : undefined}>
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width={width} height={height} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <g transform={`scale(${sx} ${sy}) translate(${-u1} ${-v1})`}>
          <image
            href={face.tex}
            width="16"
            height="16"
            preserveAspectRatio="xMinYMin slice"
            style={{ imageRendering: 'pixelated' }}
          />
        </g>
      </g>
    </g>
  );
}

export function DimetricBlock({
  projection = 'dimetric',
  shape = 'cube',
  translucent = false,
  all,
  top,
  left,
  right,
  front,
  side,
  frontSide = 'left',
  tint,
  topTint,
  leftTint,
  rightTint,
  elements,
  size = 32,
  alt = 'Minecraft block',
  className,
}: IsometricBlockProps) {
  const uid = useId().replace(/:/g, '');
  const { A, B, topY, UX, UY, VY, hexClipPath } = PROJECTIONS[projection];

  const proj = (x: number, y: number, z: number) => {
    const dx = x;
    const dz = 16 - z;
    const dy = 16 - y;
    return [CX + (dz - dx) * UX, topY + (dz + dx) * UY + dy * VY] as const;
  };

  const topSrc = top ?? all;
  const leftSrc = left ?? (frontSide === 'left' ? front : undefined) ?? side ?? all;
  const rightSrc =
    shape === 'pane'
      ? (right ?? top ?? all)
      : (right ?? (frontSide === 'right' ? front : undefined) ?? side ?? all);

  const resolvedTopTint = topTint ?? tint;
  const resolvedLeftTint = leftTint ?? tint;
  const resolvedRightTint = rightTint ?? tint;

  const clipId = `mc-blk-clip-${uid}`;
  const stripClipId = `mc-blk-strip-${uid}`;
  const topFilterId = `mc-blk-top-${uid}`;
  const leftFilterId = `mc-blk-left-${uid}`;
  const rightFilterId = `mc-blk-right-${uid}`;
  const leftShadeId = `mc-blk-left-shade-${uid}`;
  const rightShadeId = `mc-blk-right-shade-${uid}`;

  // Slight overlap hides subpixel seams on opaque cubes; disabled on translucent glass
  const seam = translucent ? 1 : 1.014;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={alt}
      className={className}
      style={{
        display: 'block',
        flexShrink: 0,
        pointerEvents: 'none',
        imageRendering: 'pixelated',
      }}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={hexClipPath} />
        </clipPath>

        {/* Crops the 2px center rim (columns 7–8) from Minecraft's 16×16 *_pane_top.png */}
        {shape === 'pane' && (
          <clipPath id={stripClipId}>
            <rect x="0" y="0" width="2" height="16" />
          </clipPath>
        )}

        {resolvedTopTint && <FaceFilter id={topFilterId} shade={1.0} tint={resolvedTopTint} />}
        <FaceFilter id={leftFilterId} shade={0.8} tint={resolvedLeftTint} />
        <FaceFilter id={rightFilterId} shade={0.6} tint={resolvedRightTint} />
        <FaceFilter id={leftShadeId} shade={0.8} />
        <FaceFilter id={rightShadeId} shade={0.6} />
      </defs>

      {elements && elements.length > 0 ? (
        <g>
          {sortElementsBackToFront(elements).map((el, idx) => {
            const [x1, y1, z1] = el.from;
            const [x2, y2, z2] = el.to;
            const wX = x2 - x1;
            const hY = y2 - y1;
            const dZ = z2 - z1;

            const [upX, upY] = proj(x1, y2, z1);
            const [eastX, eastY] = proj(x2, y2, z2);
            const [northX, northY] = proj(x2, y2, z1);

            return (
              <g key={idx}>
                {/* Up (+Y, 100% shade) */}
                {el.faces.up && (
                  <UvFace
                    clipId={`${uid}-e${idx}-up`}
                    transform={`matrix(${-UX * seam} ${UY * seam} ${-UX * seam} ${-UY * seam} ${upX} ${upY})`}
                    width={wX}
                    height={dZ}
                    face={el.faces.up}
                    filterId={el.faces.up.tinted && resolvedTopTint ? topFilterId : undefined}
                  />
                )}

                {/* East (+X, front-left, 80% shade) */}
                {el.faces.east && (
                  <UvFace
                    clipId={`${uid}-e${idx}-east`}
                    transform={`matrix(${UX * seam} ${UY * seam} 0 ${VY} ${eastX} ${eastY})`}
                    width={dZ}
                    height={hY}
                    face={el.faces.east}
                    filterId={el.faces.east.tinted && resolvedLeftTint ? leftFilterId : leftShadeId}
                  />
                )}

                {/* North (-Z, front-right, 60% shade) */}
                {el.faces.north && (
                  <UvFace
                    clipId={`${uid}-e${idx}-north`}
                    transform={`matrix(${UX} ${-UY} 0 ${VY} ${northX} ${northY})`}
                    width={wX}
                    height={hY}
                    face={el.faces.north}
                    filterId={el.faces.north.tinted && resolvedRightTint ? rightFilterId : rightShadeId}
                  />
                )}
              </g>
            );
          })}
        </g>
      ) : shape === 'pane' ? (
        <g>
          {/* Top 2×16 rim */}
          {topSrc && (
            <g
              transform={`matrix(${-UX} ${UY} ${UX} ${UY} ${CX - 7 * UX} ${topY + 7 * UY})`}
              clipPath={`url(#${stripClipId})`}
            >
              <image
                href={topSrc}
                x="-7"
                y="0"
                width="16"
                height="16"
                preserveAspectRatio="xMinYMin slice"
                filter={resolvedTopTint ? `url(#${topFilterId})` : undefined}
                style={{ imageRendering: 'pixelated' }}
              />
            </g>
          )}

          {/* Broad 16×16 front-left glass face */}
          {leftSrc && (
            <g transform={`matrix(${UX} ${UY} 0 ${VY} ${CX - 9 * UX} ${topY + 9 * UY})`}>
              <image
                href={leftSrc}
                width="16"
                height="16"
                preserveAspectRatio="xMinYMin slice"
                filter={`url(#${leftFilterId})`}
                style={{ imageRendering: 'pixelated' }}
              />
            </g>
          )}

          {/* Thin 2×16 right edge */}
          {rightSrc && (
            <g
              transform={`matrix(${UX} ${-UY} 0 ${VY} ${CX + 7 * UX} ${topY + 25 * UY})`}
              clipPath={`url(#${stripClipId})`}
            >
              <image
                href={rightSrc}
                x="-7"
                y="0"
                width="16"
                height="16"
                preserveAspectRatio="xMinYMin slice"
                filter={`url(#${rightFilterId})`}
                style={{ imageRendering: 'pixelated' }}
              />
            </g>
          )}
        </g>
      ) : (
        <g clipPath={`url(#${clipId})`}>
          {/* Top Face (100%) */}
          {topSrc && (
            <g
              transform={`matrix(${UX * seam} ${UY * seam} ${-UX * seam} ${UY * seam} ${CX} ${topY})`}
              filter={resolvedTopTint ? `url(#${topFilterId})` : undefined}
            >
              <image
                href={topSrc}
                width="16"
                height="16"
                preserveAspectRatio="xMinYMin slice"
                style={{ imageRendering: 'pixelated' }}
              />
            </g>
          )}

          {/* Left Face (80%) */}
          {leftSrc && (
            <g
              transform={`matrix(${UX * seam} ${UY * seam} 0 ${VY} ${CX - A} ${topY + B})`}
              filter={`url(#${leftFilterId})`}
            >
              <image
                href={leftSrc}
                width="16"
                height="16"
                preserveAspectRatio="xMinYMin slice"
                style={{ imageRendering: 'pixelated' }}
              />
            </g>
          )}

          {/* Right Face (60%) */}
          {rightSrc && (
            <g
              transform={`matrix(${UX} ${-UY} 0 ${VY} ${CX} ${topY + 2 * B})`}
              filter={`url(#${rightFilterId})`}
            >
              <image
                href={rightSrc}
                width="16"
                height="16"
                preserveAspectRatio="xMinYMin slice"
                style={{ imageRendering: 'pixelated' }}
              />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}

/** Backwards-compatible alias for existing imports in ItemSlot.tsx / mdx.tsx */
export const IsometricBlock = DimetricBlock;