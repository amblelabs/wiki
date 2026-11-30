/**
 * Vite/Astro's emitted URLs for image files stored alongside documentation.
 * Raw Markdown keeps source-relative paths, while Astro publishes the images
 * under hashed /_astro filenames. This map connects the two representations.
 */
const importedAssets = import.meta.glob(
  '../../content/docs/**/*.{avif,gif,jpeg,jpg,png,svg,webp}',
  {
    eager: true,
    query: '?url',
    import: 'default',
  },
) as Record<string, string>;

function toContentPath(modulePath: string) {
  const normalized = modulePath.replace(/\\/g, '/');
  const marker = 'content/docs/';
  const markerIndex = normalized.lastIndexOf(marker);

  return markerIndex >= 0 ? normalized.slice(markerIndex + marker.length) : normalized;
}

export const editorAssets: Record<string, string> = Object.fromEntries(
  Object.entries(importedAssets).map(([modulePath, url]) => [toContentPath(modulePath), url]),
);

/** Return the source directory of a docs page relative to `content/docs`. */
export function getEditorAssetDirectory(absolutePath: string, pagePath: string) {
  const normalized = absolutePath.replace(/\\/g, '/');
  const marker = 'content/docs/';
  const markerIndex = normalized.lastIndexOf(marker);
  const relativePath =
    markerIndex >= 0
      ? normalized.slice(markerIndex + marker.length)
      : pagePath.replace(/^content\/docs\//, '');
  const lastSlash = relativePath.lastIndexOf('/');

  return lastSlash >= 0 ? relativePath.slice(0, lastSlash) : '';
}
