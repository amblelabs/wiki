import type { APIRoute, GetStaticPaths } from 'astro';
import { docsLlms, getDocsCollectionCacheKey } from '@/lib/source';
import { i18n } from '@/lib/i18n';
import { normalizeRootMarkdownUrl } from '@/lib/shared';

export const prerender = true;

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');

function toRoutePath(path: string) {
  const normalized = normalizeRootMarkdownUrl(path);
  const relative = basePath && normalized.startsWith(`${basePath}/`)
    ? normalized.slice(basePath.length + 1)
    : normalized.replace(/^\/+/, '');
  return decodeURI(relative);
}

function toSourcePath(routePath: string) {
  const routeUrl = `/${routePath}`;
  if (routeUrl === '/llms.txt' || routeUrl === '/llms-full.txt') return routeUrl;

  const publicUrl = `${basePath}${routeUrl}` || routeUrl;
  for (const lang of i18n.languages) {
    const indexUrl = normalizeRootMarkdownUrl(
      getFumadocsRootMarkdownUrl(lang),
      lang,
    );
    if (publicUrl === indexUrl) return getFumadocsRootMarkdownUrl(lang);
  }

  return publicUrl;
}

function getFumadocsRootMarkdownUrl(lang: string) {
  const localePath = lang === i18n.defaultLanguage ? '' : `/${lang}`;
  const rootUrl = `${basePath}${localePath}` || '/';
  return rootUrl === '/' ? '/index.md' : `${rootUrl}.md`;
}

export const getStaticPaths = (async () => {
  const paths: { params: { path: string }; cacheKey: string }[] = [];
  for (const path of await docsLlms.files())
    paths.push({
      params: { path: toRoutePath(path) },
      cacheKey: getDocsCollectionCacheKey(toRoutePath(path)),
    });
  return paths;
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) =>
  (await docsLlms.serve(toSourcePath(params.path)))!;
