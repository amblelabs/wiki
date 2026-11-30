import type { APIRoute, GetStaticPaths } from 'astro';
import { getEditorAssetDirectory } from '@/lib/editor-assets';
import { getPageCacheKey, source } from '@/lib/source';
import { i18n } from '@/lib/i18n';

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');

type EditorMetaProps = {
  path: string;
  url: string;
  title: string;
  description: string;
  assetDirectory: string;
};

function normalizeKey(input: string) {
  let path = input.replace(/^\/+|\/+$/g, '');
  const baseSegment = basePath.replace(/^\/+|\/+$/g, '');

  if (baseSegment && (path === baseSegment || path.startsWith(`${baseSegment}/`))) {
    path = path.slice(baseSegment.length).replace(/^\/+/, '');
  }

  if (path.startsWith('content/docs/')) path = path.slice('content/docs/'.length);
  return path;
}

function getGitHubContentPath(absolutePath: string, pagePath: string) {
  const normalized = absolutePath.replace(/\\/g, '/');
  const marker = 'content/docs/';
  const markerIndex = normalized.lastIndexOf(marker);
  const relativePath = markerIndex >= 0
    ? normalized.slice(markerIndex + marker.length)
    : pagePath.replace(/^content\/docs\//, '').replace(/^\/+/, '');

  return `content/docs/${relativePath}`;
}

export const prerender = true;

export const getStaticPaths = (async () => {
  const documents = new Map<string, { props: EditorMetaProps; cacheKey: string }>();

  for (const lang of i18n.languages) {
    for (const page of source.getPages(lang)) {
      const slugPath = page.slugs.join('/') || 'index';
      const localePath = lang === i18n.defaultLanguage ? slugPath : `${lang}/${slugPath}`;
      const document: EditorMetaProps = {
        path: getGitHubContentPath(page.absolutePath, page.path),
        url: page.url,
        title: page.data.title,
        description: page.data.description ?? '',
        assetDirectory: getEditorAssetDirectory(page.absolutePath, page.path),
      };
      const aliases = new Set<string>([
        page.url,
        localePath,
        ...(lang === i18n.defaultLanguage ? [page.path, slugPath] : []),
      ]);

      for (const alias of aliases) {
        const key = normalizeKey(alias);
        if (!key || documents.has(key)) continue;
        documents.set(key, { props: document, cacheKey: getPageCacheKey(page.path, lang) });
      }

      // Also accept the public Markdown URL (for example, `ait/faq.md`).
      const routePath = normalizeKey(page.url);
      const markdownPath = routePath ? `${routePath}.md` : 'index.md';
      if (!documents.has(markdownPath)) {
        documents.set(markdownPath, { props: document, cacheKey: getPageCacheKey(page.path, lang) });
      }
    }
  }

  return [...documents].map(([path, { props, cacheKey }]) => ({ params: { path }, props, cacheKey }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
  const document = props as EditorMetaProps;
  return new Response(JSON.stringify(document), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
