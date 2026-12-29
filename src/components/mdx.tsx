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
import { Recipe } from './minecraft/Recipe';
import { RecipeLocaleProvider } from './minecraft/RecipeLocaleContext';
import { STATIC_RENDERS } from './minecraft/renders';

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
    Recipe,
    ...components,
  } satisfies MDXComponents;
}

export function MDXWrapper(props: any) {
  const { children, lang = 'en', pathname = '/', params = {}, renders = {}, ...bodyProps } = props;
  const mergedRenders = { ...STATIC_RENDERS, ...renders };

  return (
    <ContentProvider lang={lang} pathname={pathname} params={params}>
      <RecipeLocaleProvider locale={lang} renders={mergedRenders}>
        <DocsBody {...bodyProps}>
          <Lightbox selector="main img:not(.mc-slot-img)">{children}</Lightbox>
        </DocsBody>
      </RecipeLocaleProvider>
    </ContentProvider>
  );
}

// for the Fumadocs integration, `wrapper` gives the content its prose styles
export default getMDXComponents({ wrapper: MDXWrapper });
