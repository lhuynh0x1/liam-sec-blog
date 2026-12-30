import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { SECTIONS } from './config.js';

const articles = defineCollection({
  loader: glob({ base: './src/content/articles', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    section: z.enum(Object.keys(SECTIONS) as [string, ...string[]]),
    date: z.coerce.date(),
    excerpt: z.string(),
    tags: z.array(z.string()).nullish().transform(tags => tags ?? []),
    // The browser editor saves an unset select as '' or null
    difficulty: z.enum(['easy', 'medium', 'hard', 'insane', '']).nullish(),
    draft: z.boolean().default(false),
  }),
});

const certifications = defineCollection({
  loader: glob({ base: './src/content/certifications', pattern: '*.md' }),
  schema: z.object({
    name: z.string(),
    issuer: z.string(),
    badge: z.string(),
    certificate: z.string().nullish(),
    order: z.number().default(99),
    featured: z.boolean().default(false),
  }),
});

const profile = defineCollection({
  loader: glob({ base: './src/content', pattern: 'profile.md' }),
  schema: z.object({
    name: z.string(),
    headline: z.string(),
    whoami: z.string(),
    intro: z.string(),
  }),
});

export const collections = { articles, certifications, profile };
