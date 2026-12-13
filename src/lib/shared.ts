import { createGetUrl } from 'fumadocs-core/source';

import { uiTranslations } from 'fumadocs-ui/i18n';
import { getLocaleDefinition, i18n } from '@/lib/i18n';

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

const localeMessages: Record<string, Record<string, string>> = {
  ru: {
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
    "Not translated yet(untranslated page notice title)": "Page non traduite",
    "This page is currently shown in English because a translation is not available.(untranslated page notice description)": "Cette page est actuellement affichée en anglais.",
  },
  uk: {
    "Not translated yet(untranslated page notice title)": "Сторінку ще не перекладено",
    "This page is currently shown in English because a translation is not available.(untranslated page notice description)": "Наразі цю сторінку показано англійською мовою.",
  },
  cn: {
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
};

const localeTranslations = Object.fromEntries(
  i18n.languages.map((language) => [
    language,
    {
      displayName: getLocaleDefinition(language).displayName,
      ...localeMessages[language],
    },
  ]),
);

export const translations = i18n
  .translations()
  .extend(uiTranslations())
  .extend({
    keys: [
      'Not translated yet(untranslated page notice title)',
      'This page is currently shown in English because a translation is not available.(untranslated page notice description)',
    ],
  })
  .add(localeTranslations);
