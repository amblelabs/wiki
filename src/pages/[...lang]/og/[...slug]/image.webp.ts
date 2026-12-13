import type { APIRoute, GetStaticPaths } from 'astro';
import { getPageContentCacheKey, source } from '@/lib/source';
import { appName } from '@/lib/shared';
import { getCategoryOgData } from '@/lib/categories';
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
      props: {
        title: page.data.title,
        description: page.data.description ?? '',
        category: page.slugs[0] ?? '',
      },
      cacheKey: getPageContentCacheKey(page.path, lang),
    })),
  )) satisfies GetStaticPaths;

const cache: Record<string, Buffer> = {};

type OGProps = {
  title: string;
  description: string;
  category: string;
};

export const GET: APIRoute<OGProps> = async ({ props }) => {
  const meta = getCategoryOgData(props.category);
  const buffer = cache[meta.relativePath] = cache[meta.relativePath] ?? await readFile(meta.relativePath);

  return generateOGImage({
    title: props.title,
    description: props.description,
    site: meta.name,
    type: appName,
    color: meta.theme.primary,
    bgColor: meta.theme.background,
    textColor: meta.theme.text,
    data: buffer,
  });
};
