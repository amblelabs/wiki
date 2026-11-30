import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { getPageContentCacheKey, source } from '@/lib/source';
import { appName, ogData } from '@/lib/shared';
import { generateOGImage } from '@/components/og';
import { readFile } from 'fs/promises';
import { i18n } from '@/lib/i18n';

export const prerender = true;

export const getStaticPaths = (() =>
  i18n.languages.flatMap((lang) =>
    source.getPages(lang).map((page) => ({
      params: {
        lang: lang === i18n.defaultLanguage ? undefined : lang,
        slug: decodeURI(page.slugs.join('/')) || undefined,
      },
      props: { page },
      cacheKey: getPageContentCacheKey(page.path, lang),
    })),
  )) satisfies GetStaticPaths;

const cache: Record<string, Buffer> = {};

export const GET: APIRoute<InferGetStaticPropsType<typeof getStaticPaths>> = async ({
  props: { page },
}) => {
  const meta = ogData[page.slugs[0] as keyof typeof ogData] ?? ogData.common;
  const buffer = cache[meta.relativePath] = cache[meta.relativePath] ?? await readFile(meta.relativePath);
  return generateOGImage({
    title: page.data.title,
    description: page.data.description,
    site: meta.name,
    type: appName,
    color: '#ad5602',
    bgColor: '#452201',
    textColor: '#e67300',
    data: buffer,
  });
};
