import type { CollectionEntry } from 'astro:content'

export const BLOG_CATEGORY_ORDER = ['tech', 'bangumi', 'essay', 'journal'] as const

export type BlogCategory = (typeof BLOG_CATEGORY_ORDER)[number]

export const BLOG_CATEGORY_LABELS = {
  zh: {
    tech: '技术',
    bangumi: '番剧',
    essay: '随笔',
    journal: '月记'
  },
  en: {
    tech: 'Technical',
    bangumi: 'Bangumi',
    essay: 'Essay',
    journal: 'Journal'
  }
} as const

export const MOMENT_KIND_ORDER = ['status', 'review'] as const

export type MomentKind = (typeof MOMENT_KIND_ORDER)[number]

export type BlogPostEntry = CollectionEntry<'blog'> | CollectionEntry<'blogEn'>
export type NoteEntry = CollectionEntry<'notes'>
export type MomentEntry = CollectionEntry<'moments'>
export type LongformEntry = BlogPostEntry | NoteEntry
export type LocalizedLongformEntry = CollectionEntry<'blogEn'> | NoteEntry
export type ContentEntry = BlogPostEntry | NoteEntry | MomentEntry

export type ContentSection = 'blog' | 'notes' | 'moments'

export interface SourceMetadata {
  sourceType?: string
  sourceUrl?: string
  sourceId?: string
  sourceImportedAt?: Date
  sourceOriginalCreatedAt?: Date
  sourceOriginalUpdatedAt?: Date
}
