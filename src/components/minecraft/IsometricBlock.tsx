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

type FaceDir = 'east' | 'up' | 'north';

interface Box3D {
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
}

interface Rect2D {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface RawFace {
  elementIndex: number;
  element: DimetricElement;
  dir: FaceDir;
  face: DimetricFace;
  bounds: Box3D;
  cutsA: number[]; // east: Y, up: X, north: X
  cutsB: number[]; // east: Z, up: Z, north: Y
}

interface SortedFaceQuad {
  key: string;
  elementIndex: number;
  element: DimetricElement;
  dir: FaceDir;
  face: DimetricFace;
  bounds: Box3D;
  corners: [number, number, number][];
  isClipped: boolean;
}

const EPS = 1e-4;
const MAX_CUTS_PER_AXIS = 16;

const overlaps = (a1: number, a2: number, b1: number, b2: number) =>
  a1 < b2 - EPS && b1 < a2 - EPS;

const strictlyInside = (val: number, lo: number, hi: number) =>
  val > lo + EPS && val < hi - EPS;

function pushUniqueCut(list: number[], value: number) {
  if (list.length >= MAX_CUTS_PER_AXIS) return;
  for (let i = 0; i < list.length; i++) {
    if (Math.abs(list[i] - value) <= EPS) return;
  }
  list.push(value);
}

function buildIntervals(lo: number, hi: number, cuts: number[]): [number, number][] {
  if (cuts.length === 0) return [[lo, hi]];
  const sorted = cuts.slice().sort((a, b) => a - b);
  const pts = [lo, ...sorted, hi];
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    if (pts[i + 1] - pts[i] > EPS) out.push([pts[i], pts[i + 1]]);
  }
  return out;
}

function faceCorners(dir: FaceDir, b: Box3D): [number, number, number][] {
  if (dir === 'east') {
    return [
      [b.x1, b.y1, b.z1],
      [b.x1, b.y2, b.z1],
      [b.x1, b.y2, b.z2],
      [b.x1, b.y1, b.z2],
    ];
  }
  if (dir === 'up') {
    return [
      [b.x1, b.y1, b.z1],
      [b.x2, b.y1, b.z1],
      [b.x2, b.y1, b.z2],
      [b.x1, b.y1, b.z2],
    ];
  }
  return [
    [b.x1, b.y1, b.z1],
    [b.x2, b.y1, b.z1],
    [b.x2, b.y2, b.z1],
    [b.x1, b.y2, b.z1],
  ];
}

/** True if `a` sits strictly behind `b` along at least one axis from the (+X, +Y, -Z) camera */
function faceBehind(a: Box3D, b: Box3D): boolean {
  const bx = a.x2 <= b.x1 + EPS && a.x1 < b.x2 - EPS;
  const by = a.y2 <= b.y1 + EPS && a.y1 < b.y2 - EPS;
  const bz = a.z1 >= b.z2 - EPS && a.z2 > b.z1 + EPS;
  return bx || by || bz;
}

function rectsOverlap(a: Rect2D, b: Rect2D): boolean {
  return (
    a.minX < b.maxX - EPS &&
    b.minX < a.maxX - EPS &&
    a.minY < b.maxY - EPS &&
    b.minY < a.maxY - EPS
  );
}

function faceDepth(b: Box3D): number {
  return b.x1 + b.x2 + (b.y1 + b.y2) + (32 - b.z1 - b.z2);
}

function buildSortedFaces(
  elements: DimetricElement[],
  project: (x: number, y: number, z: number) => readonly [number, number]
): SortedFaceQuad[] {
  const rawFaces: RawFace[] = [];

  // 1. Extract the 3 visible faces per element
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const x1 = Math.min(el.from[0], el.to[0]);
    const x2 = Math.max(el.from[0], el.to[0]);
    const y1 = Math.min(el.from[1], el.to[1]);
    const y2 = Math.max(el.from[1], el.to[1]);
    const z1 = Math.min(el.from[2], el.to[2]);
    const z2 = Math.max(el.from[2], el.to[2]);

    if (el.faces.east && y2 - y1 > EPS && z2 - z1 > EPS) {
      rawFaces.push({
        elementIndex: i,
        element: el,
        dir: 'east',
        face: el.faces.east,
        bounds: { x1: x2, x2, y1, y2, z1, z2 },
        cutsA: [],
        cutsB: [],
      });
    }
    if (el.faces.up && x2 - x1 > EPS && z2 - z1 > EPS) {
      rawFaces.push({
        elementIndex: i,
        element: el,
        dir: 'up',
        face: el.faces.up,
        bounds: { x1, x2, y1: y2, y2, z1, z2 },
        cutsA: [],
        cutsB: [],
      });
    }
    if (el.faces.north && x2 - x1 > EPS && y2 - y1 > EPS) {
      rawFaces.push({
        elementIndex: i,
        element: el,
        dir: 'north',
        face: el.faces.north,
        bounds: { x1, x2, y1, y2, z1, z2: z1 },
        cutsA: [],
        cutsB: [],
      });
    }
  }

  // 2. Collect orthogonal intersection lines between crossing faces
  const rank = (d: FaceDir) => (d === 'east' ? 0 : d === 'up' ? 1 : 2);

  for (let i = 0; i < rawFaces.length; i++) {
    for (let j = i + 1; j < rawFaces.length; j++) {
      const a = rawFaces[i];
      const b = rawFaces[j];
      if (a.dir === b.dir) continue;

      const first = rank(a.dir) < rank(b.dir) ? a : b;
      const second = rank(a.dir) < rank(b.dir) ? b : a;
      const fb = first.bounds;
      const sb = second.bounds;

      if (first.dir === 'east' && second.dir === 'up') {
        if (
          overlaps(fb.z1, fb.z2, sb.z1, sb.z2) &&
          strictlyInside(sb.y1, fb.y1, fb.y2) &&
          strictlyInside(fb.x1, sb.x1, sb.x2)
        ) {
          pushUniqueCut(first.cutsA, sb.y1); // cut east along Y
          pushUniqueCut(second.cutsA, fb.x1); // cut up along X
        }
      } else if (first.dir === 'east' && second.dir === 'north') {
        if (
          overlaps(fb.y1, fb.y2, sb.y1, sb.y2) &&
          strictlyInside(sb.z1, fb.z1, fb.z2) &&
          strictlyInside(fb.x1, sb.x1, sb.x2)
        ) {
          pushUniqueCut(first.cutsB, sb.z1); // cut east along Z
          pushUniqueCut(second.cutsA, fb.x1); // cut north along X
        }
      } else if (first.dir === 'up' && second.dir === 'north') {
        if (
          overlaps(fb.x1, fb.x2, sb.x1, sb.x2) &&
          strictlyInside(sb.z1, fb.z1, fb.z2) &&
          strictlyInside(fb.y1, sb.y1, sb.y2)
        ) {
          pushUniqueCut(first.cutsB, sb.z1); // cut up along Z
          pushUniqueCut(second.cutsB, fb.y1); // cut north along Y
        }
      }
    }
  }

  // 3. Subdivide only faces that were actually cut
  const quads: SortedFaceQuad[] = [];
  const screenRects: Rect2D[] = [];

  for (let i = 0; i < rawFaces.length; i++) {
    const rf = rawFaces[i];
    const b = rf.bounds;
    const isClipped = rf.cutsA.length > 0 || rf.cutsB.length > 0;

    const rangeA =
      rf.dir === 'east'
        ? buildIntervals(b.y1, b.y2, rf.cutsA)
        : buildIntervals(b.x1, b.x2, rf.cutsA);
    const rangeB =
      rf.dir === 'north'
        ? buildIntervals(b.y1, b.y2, rf.cutsB)
        : buildIntervals(b.z1, b.z2, rf.cutsB);

    let subIdx = 0;
    for (let ai = 0; ai < rangeA.length; ai++) {
      for (let bi = 0; bi < rangeB.length; bi++) {
        const [a1, a2] = rangeA[ai];
        const [b1, b2] = rangeB[bi];
        const sub: Box3D =
          rf.dir === 'east'
            ? { x1: b.x1, x2: b.x1, y1: a1, y2: a2, z1: b1, z2: b2 }
            : rf.dir === 'up'
              ? { x1: a1, x2: a2, y1: b.y1, y2: b.y1, z1: b1, z2: b2 }
              : { x1: a1, x2: a2, y1: b1, y2: b2, z1: b.z1, z2: b.z1 };

        const corners = faceCorners(rf.dir, sub);
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let c = 0; c < 4; c++) {
          const [px, py] = project(corners[c][0], corners[c][1], corners[c][2]);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }

        quads.push({
          key: `${rf.elementIndex}-${rf.dir}-${subIdx++}`,
          elementIndex: rf.elementIndex,
          element: rf.element,
          dir: rf.dir,
          face: rf.face,
          bounds: sub,
          corners,
          isClipped,
        });
        screenRects.push({ minX, minY, maxX, maxY });
      }
    }
  }

  // 4. Topological back-to-front sort limited to screen-overlapping pairs
  const n = quads.length;
  if (n <= 1) return quads;

  const after: number[][] = Array.from({ length: n }, () => []);
  const indeg = new Array<number>(n).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!rectsOverlap(screenRects[i], screenRects[j])) continue;
      const ab = faceBehind(quads[i].bounds, quads[j].bounds);
      const ba = faceBehind(quads[j].bounds, quads[i].bounds);

      if (ab && !ba) {
        after[i].push(j);
        indeg[j]++;
      } else if (ba && !ab) {
        after[j].push(i);
        indeg[i]++;
      }
    }
  }

  const compare = (i: number, j: number) =>
    faceDepth(quads[i].bounds) - faceDepth(quads[j].bounds) ||
    quads[i].elementIndex - quads[j].elementIndex ||
    i - j;

  const queue: number[] = [];
  for (let i = 0; i < n; i++) {
    if (indeg[i] === 0) queue.push(i);
  }
  queue.sort(compare);

  const ordered: SortedFaceQuad[] = [];
  const visited = new Set<number>();

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    ordered.push(quads[cur]);

    for (let k = 0; k < after[cur].length; k++) {
      const next = after[cur][k];
      indeg[next]--;
      if (indeg[next] === 0) {
        queue.push(next);
        queue.sort(compare);
      }
    }
  }

  if (ordered.length < n) {
    const rest: number[] = [];
    for (let i = 0; i < n; i++) {
      if (!visited.has(i)) rest.push(i);
    }
    rest.sort(compare);
    for (let i = 0; i < rest.length; i++) ordered.push(quads[rest[i]]);
  }

  return ordered;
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

function getElementsFitTransform(
  elements: DimetricElement[],
  proj: (x: number, y: number, z: number) => readonly [number, number],
  maxUpscale = 1
): string | undefined {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    const [x1, y1, z1] = el.from;
    const [x2, y2, z2] = el.to;
    for (const x of [x1, x2]) {
      for (const y of [y1, y2]) {
        for (const z of [z1, z2]) {
          const [px, py] = proj(x, y, z);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
    }
  }

  const w = maxX - minX;
  const h = maxY - minY;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return undefined;

  const target = FIT_HEIGHT; // 92, matching full 16×16×16 cubes
  const scale = Math.min(maxUpscale, target / w, target / h);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return `translate(50 50) scale(${scale}) translate(${-cx} ${-cy})`;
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
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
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

  const hasElements = Boolean(elements && elements.length > 0);
  const sortedFaces = hasElements ? buildSortedFaces(elements!, proj) : [];

  const renderElementFace = (q: SortedFaceQuad) => {
    const el = q.element;
    const x1 = Math.min(el.from[0], el.to[0]);
    const x2 = Math.max(el.from[0], el.to[0]);
    const y1 = Math.min(el.from[1], el.to[1]);
    const y2 = Math.max(el.from[1], el.to[1]);
    const z1 = Math.min(el.from[2], el.to[2]);
    const z2 = Math.max(el.from[2], el.to[2]);
    const wX = x2 - x1;
    const hY = y2 - y1;
    const dZ = z2 - z1;

    if (q.dir === 'up') {
      const [upX, upY] = proj(x1, y2, z1);
      return (
        <UvFace
          clipId={`${uid}-${q.key}`}
          transform={`matrix(${-UX * seam} ${UY * seam} ${-UX * seam} ${-UY * seam} ${upX} ${upY})`}
          width={wX}
          height={dZ}
          face={q.face}
          filterId={q.face.tinted && resolvedTopTint ? topFilterId : undefined}
        />
      );
    }

    if (q.dir === 'east') {
      const [eastX, eastY] = proj(x2, y2, z2);
      return (
        <UvFace
          clipId={`${uid}-${q.key}`}
          transform={`matrix(${UX * seam} ${UY * seam} 0 ${VY} ${eastX} ${eastY})`}
          width={dZ}
          height={hY}
          face={q.face}
          filterId={q.face.tinted && resolvedLeftTint ? leftFilterId : leftShadeId}
        />
      );
    }

    const [northX, northY] = proj(x2, y2, z1);
    return (
      <UvFace
        clipId={`${uid}-${q.key}`}
        transform={`matrix(${UX} ${-UY} 0 ${VY} ${northX} ${northY})`}
        width={wX}
        height={hY}
        face={q.face}
        filterId={q.face.tinted && resolvedRightTint ? rightFilterId : rightShadeId}
      />
    );
  };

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
        <clipPath id={stripClipId}>
          <rect x="0" y="0" width="2" height="16" />
        </clipPath>

        {resolvedTopTint && <FaceFilter id={topFilterId} shade={1} tint={resolvedTopTint} />}
        <FaceFilter id={leftFilterId} shade={0.8} tint={resolvedLeftTint} />
        <FaceFilter id={rightFilterId} shade={0.6} tint={resolvedRightTint} />
        <FaceFilter id={leftShadeId} shade={0.8} />
        <FaceFilter id={rightShadeId} shade={0.6} />

        {sortedFaces
          .filter((q) => q.isClipped)
          .map((q) => (
            <clipPath key={q.key} id={`${uid}-cut-${q.key}`}>
              <polygon
                points={q.corners
                  .map(([x, y, z]) => {
                    const [px, py] = proj(x, y, z);
                    return `${px.toFixed(3)},${py.toFixed(3)}`;
                  })
                  .join(' ')}
                shapeRendering="crispEdges"
              />
            </clipPath>
          ))}
      </defs>

      {hasElements ? (
        <g transform={getElementsFitTransform(elements!, proj)}>
          {sortedFaces.map((q) => (
            <g
              key={q.key}
              clipPath={q.isClipped ? `url(#${uid}-cut-${q.key})` : undefined}
            >
              {renderElementFace(q)}
            </g>
          ))}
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