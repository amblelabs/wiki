import { i18n } from '@/lib/i18n';

export function localizeHref(href: string, locale?: string): string {
  // Leave external URLs, mailto links, and hash anchors untouched
  if (/^(https?:)?\/\/|^mailto:|^#/.test(href)) {
    return href;
  }

  const normalized = href.startsWith('/') ? href : `/${href}`;
  const activeLocale = locale ?? i18n.defaultLanguage;

  if (i18n.hideLocale === 'always') {
    return normalized;
  }

  if (i18n.hideLocale === 'default-locale' && activeLocale === i18n.defaultLanguage) {
    return normalized;
  }

  // Prevent double-prefixing (e.g., /zh/zh/docs/...)
  if (normalized === `/${activeLocale}` || normalized.startsWith(`/${activeLocale}/`)) {
    return normalized;
  }

  return `/${activeLocale}${normalized}`;
}