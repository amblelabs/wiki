import type { ImageMetadata } from 'astro';
import { DEFAULT_THEME, type Theme } from './theme';

type CategoryMetadata = {
  title?: string;
  description?: string;
  ogName?: string;
  icon?: string;
  root?: boolean | string;
  theme?: Theme;
};

type ImageModule = { default: ImageMetadata };

// Category metadata is the source of truth for category discovery, icons and themes.
const metadataFiles = import.meta.glob('../../content/docs/*/meta.json', {
  eager: true,
  import: 'default',
}) as Record<string, CategoryMetadata>;

export const categoryMetadata = Object.fromEntries(
  Object.entries(metadataFiles)
    .filter(([, metadata]) => metadata.root === true)
    .map(([path, metadata]) => [path.split('/').at(-2)!, metadata]),
) as Record<string, CategoryMetadata>;

export const docsCategories = Object.keys(categoryMetadata);

const images = import.meta.glob('@/assets/*.{webp,png,jpg,jpeg,avif,gif}', {
  eager: true,
}) as Record<string, ImageModule>;

function getImageAsset(fileName?: string): ImageMetadata | undefined {
  if (!fileName) return undefined;
  return images[`/src/assets/${fileName}`]?.default;
}

const logo = getImageAsset('logo.png');
if (!logo) throw new Error('Missing default Open Graph image: src/assets/logo.png');

/** Resolve an icon asset filename from Fumadocs metadata. */
export function getContentIcon(icon?: string): ImageMetadata | undefined {
  return getImageAsset(icon);
}

export function getMainCategory(slugs?: string[]) {
  const category = slugs?.[0];
  return category && Object.hasOwn(categoryMetadata, category) ? category : undefined;
}

export function getCategoryTheme(category?: string): Theme {
  return categoryMetadata[category ?? '']?.theme ?? DEFAULT_THEME;
}

export function getCategoryOgData(category?: string) {
  const metadata = categoryMetadata[category ?? ''];
  const image = getImageAsset(metadata?.icon);
  const imageName = image && metadata?.icon ? metadata.icon : 'logo.png';

  return {
    relativePath: `src/assets/${imageName}`,
    icon: image ?? logo,
    name: image ? metadata?.ogName ?? metadata?.title ?? 'AmbleLabs' : 'AmbleLabs',
    theme: metadata?.theme ?? DEFAULT_THEME,
  };
}
