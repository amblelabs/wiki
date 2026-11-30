import type { APIRoute, GetStaticPaths } from 'astro';
import { createFromSource } from 'fumadocs-core/search/server';
import { getDocsCollectionCacheKey, source } from '@/lib/source';
import { i18n } from '@/lib/i18n';

export const prerender = true;

export const getStaticPaths = (() =>
  i18n.languages.map((lang) => ({
    params: { lang: lang === i18n.defaultLanguage ? undefined : lang },
    cacheKey: getDocsCollectionCacheKey(lang),
  }))) satisfies GetStaticPaths;

// Keep the index multilingual, and tag every page by its first slug so search
// results can be restricted to the current top-level docs category.
const server = createFromSource(source, {
  async buildIndex(page) {
    // Recent @fumadocs/astro versions expose structuredData lazily.
    // It must be invoked here so the search index receives { headings, contents },
    // rather than the getter function itself.
    const structuredData = await page.data.structuredData();

    return {
      title: page.data.title,
      description: page.data.description,
      url: page.url,
      id: page.url,
      structuredData: structuredData ?? { headings: [], contents: [] },
      tag: page.slugs[0] ?? '',
    };
  },
});

export const GET: APIRoute = () => server.staticGET();
