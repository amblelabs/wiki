import type { APIRoute, GetStaticPaths } from 'astro';
import { createFromSource } from 'fumadocs-core/search/server';
import { docsCategories, getCategoryDocsCollectionCacheKey, source } from '@/lib/source';

export const prerender = true;

type Props = {
  category: string;
};

export const getStaticPaths = (() =>
  docsCategories.map((category) => ({
    params: { category },
    props: { category },
    cacheKey: getCategoryDocsCollectionCacheKey(category),
  }))) satisfies GetStaticPaths;

export const GET: APIRoute<Props> = ({ props }) => {
  // Each exported index contains every locale, but only pages in this category.
  // Object.create keeps the original loader methods/getters while scoping getPages.
  const categorySource = Object.create(source) as typeof source;
  categorySource.getPages = () =>
    source.getPages().filter((page) => page.slugs[0] === props.category);

  const server = createFromSource(categorySource, {
    async buildIndex(page) {
      // structuredData is lazy in recent @fumadocs/astro versions.
      const structuredData = await page.data.structuredData();

      return {
        title: page.data.title,
        description: page.data.description,
        url: page.url,
        id: page.url,
        structuredData: structuredData ?? { headings: [], contents: [] },
        tag: props.category,
      };
    },
  });

  return server.staticGET();
};
