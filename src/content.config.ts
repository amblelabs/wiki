import { defineCollection, z } from 'astro:content';
import { metaSchema } from 'fumadocs-core/source/schema';
import { metaLoader, pageLoader } from '@fumadocs/astro/loaders';
import { themeSchema } from './lib/theme';

export const collections = {
  docs: defineCollection({ loader: pageLoader() }),
  meta: defineCollection({
    loader: metaLoader(),
    schema: metaSchema.extend({
      theme: themeSchema.optional(),
      ogName: z.string().optional(),
    }),
  }),
};
