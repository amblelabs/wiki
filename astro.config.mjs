// @ts-check
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import fumadocs from '@fumadocs/astro';
import sitemap from '@astrojs/sitemap';

const localeConfig = JSON.parse(
  readFileSync(new URL('./src/config/locales.json', import.meta.url), 'utf8'),
);
const localeCodes = Object.keys(localeConfig.languages);
const locales = Object.fromEntries(
  localeCodes.map((code) => [code, localeConfig.languages[code].hreflang]),
);
const localeSuffix = new RegExp(`^(.*)\\.(${localeCodes.join('|')})$`);
const defaultHreflang = locales[localeConfig.defaultLanguage];

const docsRoot = fileURLToPath(new URL('./content/docs/', import.meta.url));
const docsPagePaths = new Set();

function encodeSlug(slug) {
  return encodeURI(slug).replace(/[#?]/g, (character) => encodeURIComponent(character));
}

// Only include real MDX files. Astro's i18n fallback routes are also discovered
// by the sitemap integration, but they are duplicate pages, not translations.
function collectDocsPagePaths(directory = docsRoot) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const filePath = join(directory, entry.name);
    if (entry.isDirectory()) {
      collectDocsPagePaths(filePath);
      continue;
    }

    if (!entry.isFile() || !entry.name.endsWith('.mdx')) continue;

    const parts = relative(docsRoot, filePath).split(sep);
    const fileName = parts.pop().slice(0, -'.mdx'.length);
    const localeMatch = localeSuffix.exec(fileName);
    const locale = localeMatch?.[2] ?? localeConfig.defaultLanguage;
    const pageName = localeMatch?.[1] ?? fileName;
    const folderSlugs = parts.filter((part) => !/^\(.+\)$/.test(part));
    const slugs = pageName === 'index' ? folderSlugs : [...folderSlugs, pageName];

    if (locale !== localeConfig.defaultLanguage) slugs.unshift(locale);

    const pathname = `/${slugs.map(encodeSlug).join('/')}`;
    docsPagePaths.add(pathname.replace(/\/+$/, '') || '/');
  }
}

collectDocsPagePaths();

function isIndexableDocsPage(page) {
  const pathname = new URL(page).pathname.replace(/\/+$/, '') || '/';
  return docsPagePaths.has(pathname);
}

export default defineConfig({
  site: 'https://wiki.amblelabs.dev',
  trailingSlash: 'never',
  integrations: [
    fumadocs({
      components: './src/components/mdx.tsx',
      includeProcessedMarkdown: true,
      lastModified: true,
      // extractLinkReferences: true,
    }),
    sitemap({
      filter: isIndexableDocsPage,
      i18n: {
        defaultLocale: localeConfig.defaultLanguage,
        locales,
      },
      serialize(item) {
        const defaultAlternate = item.links?.find((link) => link.lang === defaultHreflang);
        if (!defaultAlternate) return item;

        return {
          ...item,
          links: [
            ...(item.links ?? []),
            { lang: 'x-default', url: defaultAlternate.url },
          ],
        };
      },
    }),
  ],
  build:{
    format: 'file',
  },
  experimental: {
    incrementalBuild: true,
    parallelPrerender: true,
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      noExternal: [
        "fumadocs-ui",
      ],
    },
  },
});
