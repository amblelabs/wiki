import type { APIRoute } from 'astro';
import { getIndexablePages, getPageSeo } from '@/lib/seo';

export const prerender = true;

const site = new URL(import.meta.env.SITE ?? 'https://wiki.amblelabs.dev');
const pages = getIndexablePages();

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll("'", '&apos;');
}

export const GET: APIRoute = () => {
  const urls = pages.map((page) => {
    const { alternates } = getPageSeo(page, site);
    const lastModified = page.data.lastModified;
    const lastmod = lastModified instanceof Date
      ? `<lastmod>${lastModified.toISOString()}</lastmod>`
      : typeof lastModified === 'string'
        ? `<lastmod>${escapeXml(lastModified)}</lastmod>`
        : '';
    const xDefault = alternates.find((alternate) => alternate.hreflang === 'en');
    const links = alternates.map((alternate) =>
      `<xhtml:link rel="alternate" hreflang="${escapeXml(alternate.hreflang)}" href="${escapeXml(alternate.href)}" />`,
    );
    if (xDefault) {
      links.push(
        `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(xDefault.href)}" />`,
      );
    }

    return [
      '<url>',
      `<loc>${escapeXml(new URL(page.url, site).href)}</loc>`,
      lastmod,
      ...links,
      '</url>',
    ].filter(Boolean).join('');
  }).join('');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    urls,
    '</urlset>',
  ].join('');

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
