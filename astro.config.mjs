import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://floydcreativeak.com',
  build: { inlineStylesheets: 'always' },
  compressHTML: true,
  // The questionnaire (/start/) is sent to clients directly, so it stays out of search.
  integrations: [sitemap({ filter: (page) => !page.includes('/start') })],
});
