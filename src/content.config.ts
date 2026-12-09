// Projects shown in the Work section. Each project is one Markdown file in
// src/content/work/ (frontmatter only), usually added through Pages CMS.
// Images live in src/content/work/images/ and are referenced by file name.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const work = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/work' }),
  schema: z
    .object({
      title: z.string().min(1),
      type: z.enum(['website', 'branding']),
      year: z.coerce.number().int().optional(),
      summary: z.string().optional(),
      image: z.string().min(1),
      alt: z.string().min(1),
      url: z.string().url().optional().or(z.literal('')),
      gallery: z.array(z.object({ image: z.string().min(1), alt: z.string().min(1) })).optional().nullable(),
      order: z.coerce.number().optional().nullable(),
      draft: z.boolean().default(false),
    })
    .refine((p) => p.type !== 'website' || !!p.url, { message: 'A website project needs a link (url).', path: ['url'] }),
});

export const collections = { work };
