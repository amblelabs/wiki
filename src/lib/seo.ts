import { i18n } from './i18n';
import { source } from './source';

const hreflangLocales: Record<string, string> = {
  en: 'en',
  cn: 'zh-CN',
  ru: 'ru',
  fr: 'fr',
  uk: 'uk',
  es: 'es',
};

type SeoPage = {
  slugs: string[];
  url: string;
  locale?: string;
  absolutePath?: string;
};

/**
 * Return canonical and hreflang URLs for one docs page.
 * Fumadocs creates locale routes for English fallback pages too; those routes
 * canonicalize to English and are deliberately omitted from the hreflang set.
 */
export function getPageSeo(page: SeoPage, site: URL) {
  const defaultPage = source.getPage(page.slugs, i18n.defaultLanguage);
  const locale = page.locale ?? i18n.defaultLanguage;
  const localizedPage = source.getPage(page.slugs, locale) ?? page;
  const isEnglishFallback =
    locale !== i18n.defaultLanguage &&
    defaultPage !== undefined &&
    localizedPage.absolutePath === defaultPage.absolutePath;
  const canonicalPage = isEnglishFallback ? defaultPage : localizedPage;

  const alternates = i18n.languages.flatMap((language) => {
    const alternate = source.getPage(page.slugs, language);
    if (!alternate) return [];

    // Only advertise locales with a distinct source file. The loader's
    // inherited English fallback is not a real translation.
    if (
      language !== i18n.defaultLanguage &&
      defaultPage &&
      alternate.absolutePath === defaultPage.absolutePath
    ) {
      return [];
    }

    return [{
      hreflang: hreflangLocales[language],
      href: new URL(alternate.url, site).href,
    }];
  });

  return {
    canonicalUrl: new URL(canonicalPage.url, site).href,
    alternates,
  };
}

/** Pages that should be in the sitemap: English originals and real translations. */
export function getIndexablePages() {
  const pages: ReturnType<typeof source.getPages> = [];

  for (const language of i18n.languages) {
    for (const page of source.getPages(language)) {
      if (language !== i18n.defaultLanguage) {
        const defaultPage = source.getPage(page.slugs, i18n.defaultLanguage);
        if (defaultPage && page.absolutePath === defaultPage.absolutePath) continue;
      }

      pages.push(page);
    }
  }

  return pages;
}
