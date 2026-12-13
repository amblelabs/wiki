import { T } from '@fuma-translate/react';
import { type SerializedPageTree, useFumadocsLoader } from 'fumadocs-core/source/client';
import type { TOCItemType } from 'fumadocs-core/toc';
import { DocsLayout } from 'fumadocs-ui/layouts/spacious';
import { Callout } from 'fumadocs-ui/components/callout';
import {
  DocsDescription,
  DocsPage,
  DocsTitle,
  PageLastUpdate,
} from 'fumadocs-ui/layouts/spacious/page';
import { Provider, type ProviderProps } from '@/components/provider';
import { baseOptions } from '@/lib/layout.shared';
import { getLocaleDefinition } from '@/lib/i18n';
import { DocsFooter } from './footer';
import { ViewOptionsPopover } from './page-actions';

export interface DocsProps extends ProviderProps {
  tree: SerializedPageTree;
  title: string;
  description?: string;
  toc: TOCItemType[];
  markdownUrl: string;
  githubUrl: string;
  /** Whether this page has a translation in the requested locale. */
  isTranslated: boolean;
  lastModified?: Date;
}

/**
 * The React island of docs pages, the content is passed as children.
 */
export function Docs({
  tree,
  title,
  description,
  toc,
  markdownUrl,
  githubUrl,
  lang,
  category,
  isTranslated,
  lastModified,
  children,
  ...props
}: DocsProps) {
  const data = useFumadocsLoader({ tree });
  const noticeLang = getLocaleDefinition(lang).htmlLang;

  return (
    <Provider {...props} category={category} lang={lang}>
      <DocsLayout {...baseOptions(lang, category !== undefined)} tree={data.tree}>
        <DocsPage
          toc={toc}
          slots={{
            footer: () => <DocsFooter lang={lang} />,
          }}>
          <DocsTitle>{title}</DocsTitle>
          <DocsDescription>{description}</DocsDescription>
          <div className="flex flex-row gap-2 items-center border-b -mt-4 pb-6">
            <ViewOptionsPopover markdownUrl={markdownUrl} githubUrl={githubUrl} />
          </div>
          {!isTranslated && (
            <Callout
              type="info"
              title={
                <span lang={noticeLang}>
                  <T text="Not translated yet" note="untranslated page notice title" />
                </span>
              }
            >
              <span lang={noticeLang}>
                <T
                  text="This page is currently shown in English because a translation is not available."
                  note="untranslated page notice description"
                />
              </span>
            </Callout>
          )}
          {children}

          {lastModified && <PageLastUpdate date={lastModified} />}
        </DocsPage>
      </DocsLayout>
    </Provider>
  );
}
