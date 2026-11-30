import defaultMdxComponents from 'fumadocs-ui/mdx';
import { DynamicLink } from 'fumadocs-core/dynamic-link';
import * as FilesComponents from "fumadocs-ui/components/files";
import * as TabsComponents from "fumadocs-ui/components/tabs";
import * as StepsComponents from "fumadocs-ui/components/steps";
import { DocsBody } from 'fumadocs-ui/layouts/spacious/page';
import type { MDXComponents } from 'mdx/types';

import { Accordion, Accordions } from "fumadocs-ui/components/accordion";
import { Lightbox } from "./astro-lightbox";

import { GreedCalc } from "./greed-calc";
import { Meteors } from "./meteors";
import { ContentProvider } from '@/components/provider';

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    ...TabsComponents,
    ...FilesComponents,
    ...StepsComponents,
    DynamicLink,
    Accordion,
    Accordions,
    GreedCalc,
    Meteors,
    ...components,
  } satisfies MDXComponents;
}

export function MDXWrapper(props: any) {
  const { children, lang = 'en', pathname = '/', params = {}, ...bodyProps } = props;

  return (
    <ContentProvider lang={lang} pathname={pathname} params={params}>
      <DocsBody {...bodyProps}>
        <Lightbox selector="main img">{children}</Lightbox>
      </DocsBody>
    </ContentProvider>
  );
}

// for the Fumadocs integration, `wrapper` gives the content its prose styles
export default getMDXComponents({ wrapper: MDXWrapper });
