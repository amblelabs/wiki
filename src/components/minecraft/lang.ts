import langData from '@/data/generated/lang.json';
import { splitId } from './items';

const LANG_BY_LOCALE = langData as Record<string, Record<string, string>>;

const LOCALE_TO_MC_LANG: Record<string, string> = {
  en: 'en_us',
  cn: 'zh_cn',
  'zh-cn': 'zh_cn',
  'zh-tw': 'zh_tw',
  es: 'es_es',
  fr: 'fr_fr',
  ru: 'ru_ru',
  uk: 'uk_ua'
};

function toMcLocale(locale?: string): string {
  if (!locale) return 'en_us';
  const lower = locale.toLowerCase().replace('-', '_');
  if (LANG_BY_LOCALE[lower]) return lower;
  return LOCALE_TO_MC_LANG[locale.toLowerCase()] ?? LOCALE_TO_MC_LANG[lower.split('_')[0]] ?? 'en_us';
}

export function getTranslatedItemName(id: string, locale?: string): string | undefined {
  const [ns, p] = splitId(id);
  const mcLocale = toMcLocale(locale);
  const dict = LANG_BY_LOCALE[mcLocale];
  const en = LANG_BY_LOCALE['en_us'];

  return (
    dict?.[`item.${ns}.${p}`] ??
    dict?.[`block.${ns}.${p}`] ??
    en?.[`item.${ns}.${p}`] ??
    en?.[`block.${ns}.${p}`]
  );
}