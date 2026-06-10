import { Icons } from '@/libs/icons'

export type { IntegrationUserConfig } from './integrations-config'
export type { ThemeUserConfig } from './theme-config'
export type { UserInputConfig as Config, UserConfig as ConfigOutput } from './user-config'
export type { BaseCardProps, CardProps, ProjectCardProps } from './components'
export type {
  BlogCategory,
  BlogPostEntry,
  ContentEntry,
  ContentSection,
  LocalizedLongformEntry,
  LongformEntry,
  MomentEntry,
  MomentKind,
  NoteEntry,
  SourceMetadata
} from './content'
export { BLOG_CATEGORY_LABELS, BLOG_CATEGORY_ORDER, MOMENT_KIND_ORDER } from './content'

export interface SiteMeta {
  title: string
  description?: string
  ogImage?: string | undefined
  articleDate?: string | undefined
}

export type CardListData = {
  title: string
  list: CardList
}

export type CardList = {
  title: string
  link?: string
  children?: CardList
}[]

export type TimelineEvent = {
  date: string
  content: string
}

export type iconsType = keyof typeof Icons

export { socialLinks } from './constants'
