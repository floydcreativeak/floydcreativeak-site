import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import site from './src/data/site.json' with { type: 'json' };

// The live address comes from site.json so it's set in one place.
export default defineConfig({
  site: site.url,
  integrations: [sitemap()],
  compressHTML: true,
});
