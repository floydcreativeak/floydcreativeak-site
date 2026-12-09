import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://floydcreativeak.com',
  build: { inlineStylesheets: 'always' },
  compressHTML: true,
});
