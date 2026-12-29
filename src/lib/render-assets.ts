import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';

const rawRenders = import.meta.glob<{ default: ImageMetadata }>(
  '/src/assets/renders/**/*.{png,jpg,jpeg,webp}',
  { eager: true }
);

let cachedRenders: Promise<Record<string, string>> | null = null;

/**
 * Runs Astro's built-in Sharp optimizer during `astro build`
 * and returns a serializable map: { "fabricator": "/_astro/fabricator.abc123.webp" }
 */
export function getOptimizedRenders(): Promise<Record<string, string>> {
  if (!cachedRenders) {
    cachedRenders = (async () => {
      const entries = await Promise.all(
        Object.entries(rawRenders).map(async ([filePath, mod]) => {
          // "/src/assets/renders/fabricator.png" -> "fabricator"
          // "/src/assets/renders/blocks/console.png" -> "blocks/console"
          const key = filePath
            .replace(/^\/src\/assets\/renders\//, '')
            .replace(/\.[^.]+$/, '');

          const optimized = await getImage({
            src: mod.default,
            width: 96,
            height: 96,
            format: 'webp',
            quality: 90,
          });

          return [key, optimized.src] as const;
        })
      );

      return Object.fromEntries(entries);
    })();
  }

  return cachedRenders;
}