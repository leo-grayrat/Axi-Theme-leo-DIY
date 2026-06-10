import { defineCollection, z } from 'astro:content'
import { glob } from 'astro/loaders'

function removeDupsAndLowerCase(array: string[]) {
  if (!array.length) return array
  const lowercaseItems = array.map((str) => str.toLowerCase())
  const distinctItems = new Set(lowercaseItems)
  return Array.from(distinctItems)
}

const sourceMetadataSchema = z.object({
  sourceType: z.string().optional(),
  sourceUrl: z.string().optional(),
  sourceId: z.string().optional(),
  sourceImportedAt: z.coerce.date().optional(),
  sourceOriginalCreatedAt: z.coerce.date().optional(),
  sourceOriginalUpdatedAt: z.coerce.date().optional()
})

const imageSchema = ({ image }: { image: () => any }) =>
  z.object({
    src: image(),
    alt: z.string().optional(),
    inferSize: z.boolean().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    color: z.string().optional()
  })

const baseContentSchema = ({ image }: { image: () => any }) =>
  z.object({
    title: z.string().max(60),
    description: z.string().max(160),
    publishDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    heroImage: imageSchema({ image }).optional(),
    tags: z.array(z.string()).default([]).transform(removeDupsAndLowerCase),
    language: z.string().optional(),
    draft: z.boolean().default(false),
    comment: z.boolean().default(true),
    ...sourceMetadataSchema.shape
  })

// Shared schema for both collections
const blogSchema = ({ image }: { image: () => any }) =>
  baseContentSchema({ image }).extend({
    category: z.string().optional(),
    pixivLink: z.string().optional()
  })

const notesSchema = ({ image }: { image: () => any }) =>
  baseContentSchema({ image }).extend({
    series: z.string().optional(),
    notebook: z.string().optional(),
    aliases: z.array(z.string()).default([]),
    status: z.enum(['seedling', 'evergreen', 'archived']).optional()
  })

const momentsSchema = ({ image }: { image: () => any }) =>
  z.object({
    title: z.string().max(80).optional(),
    description: z.string().max(160).default(''),
    publishDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    heroImage: imageSchema({ image }).optional(),
    tags: z.array(z.string()).default([]).transform(removeDupsAndLowerCase),
    language: z.string().optional(),
    draft: z.boolean().default(false),
    comment: z.boolean().default(false),
    kind: z.enum(['status', 'review']).default('status'),
    workTitle: z.string().optional(),
    workCover: imageSchema({ image }).optional(),
    workLink: z.string().optional(),
    images: z.array(imageSchema({ image })).default([]),
    ...sourceMetadataSchema.shape
  })

const blog = defineCollection({
  // Load Chinese version: index.md or index.mdx
  loader: glob({ base: './src/content/blogs', pattern: '**/index.{md,mdx}' }),
  schema: blogSchema
})

const blogEn = defineCollection({
  // Load English version: index-en.md or index-en.mdx
  loader: glob({ base: './src/content/blogs', pattern: '**/index-en.{md,mdx}' }),
  schema: blogSchema
})

const notes = defineCollection({
  loader: glob({ base: './src/content/notes', pattern: '**/index.{md,mdx}' }),
  schema: notesSchema
})

const moments = defineCollection({
  loader: glob({ base: './src/content/moments', pattern: '**/index.{md,mdx}' }),
  schema: momentsSchema
})

const collectionSchema = ({ image }: { image: () => any }) =>
  z.object({
    title: z.string(),
    /** Optional English title used on /en routes */
    title_en: z.string().optional(),
    description: z.string().optional(),
    /** Optional English description used on /en routes */
    description_en: z.string().optional(),
    heroImage: z
      .object({
        src: image(),
        alt: z.string().optional(),
        inferSize: z.boolean().optional(),
        width: z.number().optional(),
        height: z.number().optional()
      })
      .optional(),
    bloglist: z.array(z.string()).default([])
  })

const postCollections = defineCollection({
  loader: glob({ base: './src/content/collection', pattern: '**/*.{md,mdx}' }),
  schema: collectionSchema
})

export const collections = { blog, blogEn, notes, moments, postCollections }
