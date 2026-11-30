import { defineI18n } from 'fumadocs-core/i18n';

export const i18n = defineI18n({
  defaultLanguage: 'en',
  languages: ['en', 'cn', 'ru', 'fr', 'uk', 'es'],
  hideLocale: 'default-locale',
  parser: 'dot',
  fallbackLanguage: 'en',
});
