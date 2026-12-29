import { splitId } from './items';

type GlobAsset = string | { src: string };

const renderModules = import.meta.glob<GlobAsset>(
  '../../assets/renders/**/*.{png,PNG,webp,WEBP}',
  { eager: true, query: '?url', import: 'default' }
);

export const STATIC_RENDERS: Record<string, string> = {};

for (const [fullPath, asset] of Object.entries(renderModules)) {
  const key = fullPath
    .replace(/\\/g, '/')
    .replace(/^.*\/assets\/renders\//, '')
    .replace(/\.(png|webp)$/i, '');

  STATIC_RENDERS[key] = typeof asset === 'string' ? asset : asset.src;
}

function cleanRenderKey(key: string): string {
  return key
    .replace(/\\/g, '/')
    .replace(/^\/?(src\/)?assets\/renders\//, '')
    .replace(/^\/+/, '')
    .replace(/\.(png|webp)$/i, '');
}

export function resolveRender(
  id: string,
  explicitRender?: string,
  contextRenders?: Record<string, string>
): string | undefined {
  const merged = contextRenders ? { ...STATIC_RENDERS, ...contextRenders } : STATIC_RENDERS;
  const [ns, itemPath] = splitId(id);

  const candidates = [
    explicitRender ? cleanRenderKey(explicitRender) : undefined,
    `${ns}/${itemPath}`,
    `${ns}/items/${itemPath}`,
    `${ns}/item/${itemPath}`,
    `${ns}/blocks/${itemPath}`,
    `${ns}/block/${itemPath}`,
    `items/${itemPath}`,
    `item/${itemPath}`,
    `blocks/${itemPath}`,
    `block/${itemPath}`,
    itemPath,
  ];

  for (const key of candidates) {
    if (key && merged[key]) return merged[key];
  }

  return undefined;
}