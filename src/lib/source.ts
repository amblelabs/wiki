import { getCollection } from 'astro:content';
import { createHash } from 'node:crypto';
import { llms, loader } from 'fumadocs-core/source';
import { toFumadocsSource } from '@fumadocs/astro/source';
import { docsRoute, normalizeRootMarkdownUrl } from './shared';
import { i18n } from './i18n';

import { icons as lucideIcons } from 'lucide-react';
import { createElement } from 'react';

import Icon_AIT from "@/assets/ait.webp";
import Icon_AIT2 from "@/assets/ait2.png";
import Icon_IBD from "@/assets/ibd.webp";
import Icon_K9 from "@/assets/k9.webp";
import Icon_Stargate from "@/assets/stargate.webp";
import Icon_WA from "@/assets/wa.webp";

const customIcons = {
  ait: Icon_AIT,
  ait2: Icon_AIT2,
  k9: Icon_K9,
  ibd: Icon_IBD,
  stargate: Icon_Stargate,
  wa: Icon_WA,
};

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');

// Read each collection once so source generation and incremental cache keys use
// exactly the same content snapshot.
const [docsEntries, metaEntries] = await Promise.all([
  getCollection('docs'),
  getCollection('meta'),
]);

function hashValue(value: unknown) {
  return createHash('sha256')
    .update(JSON.stringify(value) ?? 'undefined')
    .digest('hex');
}

// lastModified is derived from the Git history and changes independently from
// the file contents. extractedReferences are also generated metadata. Neither
// should invalidate rendered pages unless the actual document/frontmatter does.
function getLastModified(value: unknown) {
  if (!value || typeof value !== 'object' || !('lastModified' in value)) return null;
  const lastModified = (value as { lastModified?: unknown }).lastModified;
  if (lastModified instanceof Date) return lastModified.toISOString();
  return typeof lastModified === 'string' ? lastModified : null;
}

function stableCollectionData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableCollectionData);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== 'lastModified' && key !== 'extractedReferences')
        .map(([key, entry]) => [key, stableCollectionData(entry)]),
    );
  }
  return value;
}

const orderedDocs = [...docsEntries].sort((a, b) => a.id.localeCompare(b.id));
const orderedMeta = [...metaEntries].sort((a, b) => a.id.localeCompare(b.id));

export const docsCategories = [
  ...new Set(
    orderedMeta
      .filter((entry) => entry.data.root === true)
      .map((entry) => entry.id.split('/')[0]!)
      .filter((category) => category !== 'common'),
  ),
];

export function getMainCategory(slugs: string[] | undefined) {
  const category = slugs?.[0];
  return category && docsCategories.includes(category) ? category : undefined;
}

// A document's body, frontmatter, and its own last-modified date form its
// page-specific content key. Use these values instead of the collection
// entry digest, which can include a repository-wide Git history revision.
const pageContentKeys = new Map(
  orderedDocs.map((entry) => [
    entry.id,
    hashValue({
      body: entry.body ?? '',
      data: stableCollectionData(entry.data),
      lastModified: getLastModified(entry.data),
    }),
  ]),
);

// Every docs page serializes a navigation tree. That tree depends on page
// frontmatter and meta files, but not on the body text of unrelated documents.
const navigationRevision = hashValue({
  docs: orderedDocs.map((entry) => [entry.id, stableCollectionData(entry.data)]),
  meta: orderedMeta.map((entry) => [entry.id, stableCollectionData(entry.data)]),
});

// Search and generated Markdown indexes depend on all documents, not just the
// page currently being rendered.
const collectionRevision = hashValue({
  docs: orderedDocs.map((entry) => [entry.id, pageContentKeys.get(entry.id)]),
  meta: orderedMeta.map((entry) => [entry.id, stableCollectionData(entry.data)]),
});

export function getPageContentCacheKey(pagePath: string, variant = '') {
  const key = pageContentKeys.get(pagePath);
  if (!key) throw new Error(`Missing incremental cache key for docs page: ${pagePath}`);
  return hashValue([key, variant]);
}

export function getNavigationCacheKey(variant = '') {
  return hashValue([navigationRevision, variant]);
}

export function getPageCacheKey(pagePath: string, variant = '') {
  return hashValue([getPageContentCacheKey(pagePath), navigationRevision, variant]);
}

export function getDocsCollectionCacheKey(variant = '') {
  return hashValue([collectionRevision, variant]);
}

/** Cache key for a search index scoped to one top-level docs category. */
export function getCategoryDocsCollectionCacheKey(category: string) {
  const prefix = `${category}/`;

  return hashValue({
    category,
    docs: orderedDocs
      .filter((entry) => entry.id.startsWith(prefix))
      .map((entry) => [entry.id, pageContentKeys.get(entry.id)]),
    meta: orderedMeta
      .filter((entry) => entry.id === 'meta.json' || entry.id.startsWith(prefix))
      .map((entry) => [entry.id, stableCollectionData(entry.data)]),
  });
}

export const source = loader({
  source: toFumadocsSource(docsEntries, metaEntries),
  // Fumadocs generates URLs separately from Astro's route base, so put the
  // deployment base before the locale segment (e.g. /wiki/ru/ait).
  baseUrl: docsRoute,
  url: (slugs, locale) => {
    const localePath = locale && locale !== i18n.defaultLanguage ? `/${locale}` : '';
    const slugPath = slugs.length > 0 ? `/${slugs.join('/')}` : '';
    return `${basePath}${localePath}${slugPath}` || '/';
  },
  i18n,
  icon(icon) {
    if (!icon) return;

    if (icon in customIcons) {
      const src = customIcons[icon as keyof typeof customIcons];

      return createElement("img", {
        ...src,
        className: "rounded-md"
      });
    }

    if (icon in lucideIcons) return createElement(lucideIcons[icon as keyof typeof lucideIcons]);
  }
});

export const docsLlms = llms(source, {
  renderUrl: (item, { lang }) => normalizeRootMarkdownUrl(item.url, lang),
  renderPage: async (page) => `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`,
});
