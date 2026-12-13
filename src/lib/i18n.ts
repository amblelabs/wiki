import { defineI18n } from 'fumadocs-core/i18n';
import localeConfig from '@/config/locales.json';

export const localeDefinitions = localeConfig.languages;
export type Locale = keyof typeof localeDefinitions;
export const defaultLanguage = localeConfig.defaultLanguage as Locale;
export const supportedLanguages = Object.keys(localeDefinitions) as [Locale, ...Locale[]];

export function getLocaleDefinition(language: string) {
  return localeDefinitions[language as Locale] ?? localeDefinitions[defaultLanguage];
}

export const i18n = defineI18n({
  defaultLanguage,
  languages: supportedLanguages,
  hideLocale: 'default-locale',
  parser: 'dot',
  fallbackLanguage: defaultLanguage,
});
