// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import fumadocs from '@fumadocs/astro';

import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://wiki.amblelabs.dev',
  trailingSlash: 'never',
  integrations: [
    fumadocs({
      components: './src/components/mdx.tsx',
      includeProcessedMarkdown: true,
      lastModified: true,
      // extractLinkReferences: true,
    }), sitemap()
  ],
  build:{
    format: 'file',
  },
  experimental: {
    incrementalBuild: true,
    parallelPrerender: true,
  },
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      noExternal: [
        "fumadocs-ui",
      ],
    },
  },
});
