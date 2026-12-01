import { createGetUrl } from 'fumadocs-core/source';

import { uiTranslations } from 'fumadocs-ui/i18n';
import { i18n } from '@/lib/i18n';

export const appName = 'AmbleLabs Wiki';
// Content remains in content/docs; only its public URL is moved to the site root.
export const docsRoute = '/';
export const docsImageRoute = '/og';

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');

// fill this with your actual GitHub info, for example:
export const gitConfig = {
  user: 'amblelabs',
  repo: 'wiki',
  repoId: 'R_kgDOR_XZug',
  comments: 'General',
  commentsId: "DIC_kwDOR_XZus4C6ja_",
  branch: 'main',
};

const images = import.meta.glob('@/assets/*.{webp,png,jpg,jpeg,avif,gif}', { eager: true });

export type Theme = {
  name: string;
  primary: string;
  background: string;
  text: string;
};

export const DEFAULT_THEME: Theme = {
  name: 'amble',
  primary: '#ad5602',
  background: '#452201',
  text: '#e67300',
}

type Wrapped = { relativePath: string, icon: ImageMetadata, name: string; theme: Theme; };
type Category = { icon: string; name: string; theme?: Theme };

async function magic<T extends Record<string, Category>>(
  obj: T,
): Promise<{ [K in keyof T]: Wrapped }> {
  const out = {} as { [K in keyof T]: Wrapped };
  for (const key in obj) {
    const inp = obj[key];

    const relativePath = "src/assets/" + inp.icon;
    const imageModule = images['/' + relativePath];

    if (!imageModule) {
      console.warn('No image', relativePath);
      continue;
    }

    out[key] = {
      relativePath: relativePath,
      icon: imageModule.default,
      name: inp.name,
      theme: inp.theme ?? DEFAULT_THEME,
    };
  }
  return out;
}

// TODO: join this with the other matcher thingy
export const ogData = await magic({
  ait: {
    icon: "ait.webp",
    name: "Adventures in Time",
  },
  ait2: {
    icon: "ait2.png",
    name: "Adventures in Time",
  },
  'brightest-day': {
    icon: "ibd.webp",
    name: "In Brightest Day",
    theme: {
      name: "brightest-day",
      primary: '#02ad19',
      background: '#01451e',
      text: '#00e608',
    },
  },
  k9: {
    icon: "k9.webp",
    name: "K9",
    theme: {
      name: "k9",
      primary: '#0210ad',
      background: '#011745',
      text: '#0000e6',
    }
  },
  stargate: {
    icon: "stargate.webp",
    name: "Stargate: Sojourner",
    theme: {
      name: "stargate",
      primary: '#7402ad',
      background: '#310145',
      text: '#a100e6',
    }
  },
  'weeping-angels': {
    icon: "wa.webp",
    name: "Weeping Angels",
    theme: {
      name: "wa",
      primary: '#575757',
      background: '#242424',
      text: '#737373',
    }
  },
  common: { icon: "logo.png", name: "AmbleLabs" },
});

/** Return a searchable top-level docs category, if the slug belongs to one. */
export function getMainCategory(slugs: string[] | undefined) {
  const category = slugs?.[0];
  if (!category || category === 'common' || !Object.hasOwn(ogData, category)) return undefined;
  return category;
}

const getImageUrl = createGetUrl(docsImageRoute, i18n);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.webp'];
  const url = getImageUrl(segments, page.locale);

  return { segments, url: `${basePath}${url}` || '/' };
}

/** URL of the root page's exported Markdown file for a given locale. */
export function getIndexMarkdownUrl(lang?: string) {
  const localePath = lang && lang !== i18n.defaultLanguage ? `/${lang}` : '';
  const rootPath = `${basePath}${localePath}` || '/';
  return rootPath === '/' ? '/index.md' : `${rootPath}/index.md`;
}

/** Fumadocs' llms helper names root pages `<page-url>.md`; remap those to index.md. */
export function normalizeRootMarkdownUrl(url: string, lang?: string) {
  const languages = lang
    ? [lang]
    : [i18n.defaultLanguage, ...i18n.languages.filter((language) => language !== i18n.defaultLanguage)];

  for (const language of languages) {
    const localePath = language === i18n.defaultLanguage ? '' : `/${language}`;
    const rootPath = `${basePath}${localePath}` || '/';
    const fumadocsPath = rootPath === '/' ? '/index.md' : `${rootPath}.md`;

    if (url === fumadocsPath) return getIndexMarkdownUrl(language);
  }

  return url;
}

export function getPageMarkdownUrl(page: { url: string; slugs: string[]; locale?: string }) {
  // Fumadocs' page-action components add Astro's configured base path
  // themselves, so these URLs must stay relative to the deployment root.
  const url = page.slugs.length === 0 ? getIndexMarkdownUrl(page.locale) : `${page.url}.md`;
  if (basePath && (url === basePath || url.startsWith(`${basePath}/`))) {
    return url.slice(basePath.length) || '/';
  }
  return url;
}

export const translations = i18n
  .translations()
  .extend(uiTranslations())
  .extend({
    keys: [
      'Not translated yet(untranslated page notice title)',
      'This page is currently shown in English because a translation is not available.(untranslated page notice description)',
    ],
  })
  .add({
    en: {
        displayName: "English",
      },
      ru: {
        displayName: "Russian",
        "Search(search trigger)": "Поиск",
        "No results found(search dialog)": "Нет результатов",
        "On this page(table of contents)": "На этой странице",
        "No Headings(table of contents)": "Нет заголовков",
        "Last updated on(page footer)": "В последний раз обновлено",
        "Choose a language(language switcher)": "Выберите язык",
        "Next Page(pagination)": "Следующая страница",
        "Previous Page(pagination)": "Предыдущая страница",
        "Toggle Theme(theme switcher)(aria-label)": "Тема",
        "Edit on GitHub(edit page)": "Изменить на GitHub",
        "Not translated yet(untranslated page notice title)": "Страница ещё не переведена",
        "This page is currently shown in English because a translation is not available.(untranslated page notice description)": "Пока эта страница отображается на английском языке.",
      },
      fr: {
        displayName: "French",
        "Not translated yet(untranslated page notice title)": "Page non traduite",
        "This page is currently shown in English because a translation is not available.(untranslated page notice description)": "Cette page est actuellement affichée en anglais.",
      },
      uk: {
        displayName: "Ukrainian",
        "Not translated yet(untranslated page notice title)": "Сторінку ще не перекладено",
        "This page is currently shown in English because a translation is not available.(untranslated page notice description)": "Наразі цю сторінку показано англійською мовою.",
      },
      es: {
        displayName: "Spanish",
      },
      cn: {
        displayName: "Chinese",
        "On this page(table of contents)": "目錄",
        "Open Search(search trigger)(aria-label)": "搜尋文檔",
        "Last updated on(page footer)": "最後更新於",
        "No results found(search dialog)": "沒有結果",
        "Previous Page(pagination)": "上一頁",
        "Next Page(pagination)": "下一頁",
        "Choose a language(language switcher)": "選擇語言",
        "Not translated yet(untranslated page notice title)": "页面尚未翻译",
        "This page is currently shown in English because a translation is not available.(untranslated page notice description)": "此页面目前以英文显示。",
      },
  });
