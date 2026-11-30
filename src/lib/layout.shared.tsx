import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, gitConfig } from './shared';
import { i18n } from './i18n';

import Logo from '@/assets/logo.png';

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');

export const logo = (
  <>
    <img
      alt="AmbleLabs Logo"
      src={Logo.src}
      sizes="100px"
      className="size-8 rounded-md logo"
    />
  </>
);

export function baseOptions(
  lang: string = i18n.defaultLanguage,
  searchEnabled = false,
): BaseLayoutProps {
  return {
    nav: {
      title: (
        <>
          {logo}
          <span className="font-medium">{appName}</span>
        </>
      ),
      url: lang === i18n.defaultLanguage ? `${basePath}/` : `${basePath}/${lang}`,
    },
    i18n: true,
    searchToggle: { enabled: searchEnabled },
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
