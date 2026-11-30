import { navigate } from 'astro:transitions/client';
import type { ReactNode } from 'react';
import { RootProvider } from 'fumadocs-ui/provider/astro';
import type { SharedProps } from 'fumadocs-ui/components/dialog/search';
import SearchDialog from '@/components/search';

import { i18nProvider } from 'fumadocs-ui/i18n';
import { translations } from '@/lib/shared';
import { i18n } from '@/lib/i18n';

export interface ProviderProps {
  lang: string;
  /** Top-level docs category used to scope search. */
  category?: string;
  /** `Astro.url.pathname` */
  pathname: string;
  /** `Astro.params` */
  params: Record<string, string | undefined>;
  /** Optional page-tree URL when the rendered route proxies another docs page. */
  activePathname?: string;
  children?: ReactNode;
}

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');

/** Build a locale URL without mistaking Astro's deployment base for a locale. */
function getLocaleUrl(pathname: string, currentLocale: string, nextLocale: string) {
  let path = pathname;

  // Astro's pathname can include the configured base (for example, `/wiki`).
  if (basePath && (path === basePath || path.startsWith(`${basePath}/`))) {
    path = path.slice(basePath.length) || '/';
  }

  // Remove only the currently active locale segment, never the deployment base.
  const currentPrefix = currentLocale === i18n.defaultLanguage ? '' : `/${currentLocale}`;
  if (currentPrefix && (path === currentPrefix || path.startsWith(`${currentPrefix}/`))) {
    path = path.slice(currentPrefix.length) || '/';
  }

  const nextPrefix = nextLocale === i18n.defaultLanguage ? '' : `/${nextLocale}`;
  return `${basePath}${nextPrefix}${path === '/' ? '/' : path}` || '/';
}

function getI18nOptions(lang: string, pathname: string) {
  return {
    ...i18nProvider(translations, lang),
    onLocaleChange: (nextLocale: string) => {
      // Locale changes must preserve query-driven pages such as `/editor?path=...`.
      const search = typeof window === 'undefined' ? '' : window.location.search;
      const hash = typeof window === 'undefined' ? '' : window.location.hash;
      navigate(`${getLocaleUrl(pathname, lang, nextLocale)}${search}${hash}`);
    },
  };
}

export function Provider({ lang, category, pathname, activePathname, params, children }: ProviderProps) {
  return (
    <RootProvider
      i18n={getI18nOptions(lang, pathname)}
      pathname={activePathname ?? pathname}
      params={params}
      navigate={navigate}
      search={
        category
          ? { SearchDialog: (props: SharedProps) => <SearchDialog {...props} tag={category} /> }
          : { enabled: false }
      }
    >
      {children}
    </RootProvider>
  );
}


/**
 * The MDX content is rendered in its own React island and needs its own provider.
 */
export function ContentProvider({ lang, pathname, params, children }: ProviderProps) {
  return (
    <RootProvider
      pathname={pathname}
      params={params}
      navigate={navigate}
      i18n={getI18nOptions(lang, pathname)}
      theme={{ enabled: false }}
      search={{ enabled: false }}
    >
      {children}
    </RootProvider>
  );
}
