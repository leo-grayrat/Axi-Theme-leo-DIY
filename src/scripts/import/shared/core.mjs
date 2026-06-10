import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

import { parse as parseHtml } from 'node-html-parser'

import minimist from '../../libs/minimist.cjs'
import slugify from '../../libs/slugify.cjs'

export const REPO_ROOT = process.cwd()
export const IMPORT_ROOT = path.join(REPO_ROOT, 'imports')
export const CONTENT_ROOTS = {
  blog: path.join(REPO_ROOT, 'src/content/blogs'),
  moments: path.join(REPO_ROOT, 'src/content/moments'),
  notes: path.join(REPO_ROOT, 'src/content/notes')
}

export function parseImportArgs(argv, defaults = {}) {
  const parsed = minimist(argv, {
    string: ['category', 'input', 'locale', 'report-name', 'section'],
    boolean: ['dry-run', 'overwrite', 'write'],
    default: {
      'dry-run': true,
      overwrite: false,
      write: false,
      locale: 'zh',
      ...defaults
    },
    alias: {
      i: 'input'
    }
  })

  if (parsed.write) {
    parsed['dry-run'] = false
  }

  return {
    category: parsed.category,
    dryRun: Boolean(parsed['dry-run']),
    input: parsed.input || parsed._[0] || '',
    limit: parsed.limit ? Number(parsed.limit) : undefined,
    locale: parsed.locale,
    overwrite: Boolean(parsed.overwrite),
    reportName: parsed['report-name'],
    section: parsed.section,
    sourceArgs: parsed,
    write: Boolean(parsed.write)
  }
}

export async function ensureImportWorkspace() {
  await Promise.all([
    fs.mkdir(path.join(IMPORT_ROOT, 'reports'), { recursive: true }),
    fs.mkdir(path.join(IMPORT_ROOT, 'review'), { recursive: true }),
    fs.mkdir(path.join(IMPORT_ROOT, 'state'), { recursive: true }),
    fs.mkdir(path.join(IMPORT_ROOT, 'tmp'), { recursive: true })
  ])
}

export async function exists(targetPath) {
  try {
    await fs.access(targetPath)
    return true
  } catch {
    return false
  }
}

export async function walkFiles(inputDir, extensions) {
  const results = []

  async function walk(currentDir) {
    const entries = await fs.readdir(currentDir, { withFileTypes: true })
    for (const entry of entries) {
      const absolutePath = path.join(currentDir, entry.name)
      if (entry.isDirectory()) {
        await walk(absolutePath)
        continue
      }

      const ext = path.extname(entry.name).toLowerCase()
      if (extensions.includes(ext)) {
        results.push(absolutePath)
      }
    }
  }

  await walk(inputDir)
  return results.sort((left, right) => left.localeCompare(right))
}

export async function readText(filePath) {
  const content = await fs.readFile(filePath, 'utf8')
  return content.replace(/^\uFEFF/, '')
}

export async function readJson(filePath) {
  return JSON.parse(await readText(filePath))
}

export function hashText(input) {
  return crypto.createHash('sha1').update(input).digest('hex')
}

export function makeSlug(input, fallbackSeed) {
  const normalized = slugify(String(input || '').trim(), {
    lower: true,
    strict: true
  })

  if (normalized) {
    return normalized
  }

  return `entry-${hashText(String(fallbackSeed || Date.now())).slice(0, 10)}`
}

export function normalizeWhitespace(input) {
  return String(input || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function stripMarkdown(input) {
  return normalizeWhitespace(
    String(input || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/!\[[^\]]*]\(([^)]+)\)/g, ' ')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/[*_>~-]/g, ' ')
  )
}

export function makeDescription(input, maxLength = 140) {
  const compact = stripMarkdown(input).replace(/\s+/g, ' ').trim()
  if (!compact) {
    return 'Imported content.'
  }
  if (compact.length <= maxLength) {
    return compact
  }
  return `${compact.slice(0, maxLength - 3).trim()}...`
}

export function normalizeDate(input, fallback = new Date()) {
  if (!input) {
    return fallback.toISOString()
  }

  const raw = String(input).trim()
  const numeric = Number(raw)
  const normalizedInput =
    Number.isFinite(numeric) && /^\d+(\.\d+)?$/.test(raw)
      ? raw.length <= 10
        ? numeric * 1000
        : numeric
      : input

  const parsed = new Date(normalizedInput)
  if (Number.isNaN(parsed.valueOf())) {
    return fallback.toISOString()
  }

  return parsed.toISOString()
}

export function extractFrontmatter(markdown) {
  const raw = String(markdown || '')
  if (!raw.startsWith('---\n')) {
    return { body: raw, data: {} }
  }

  const endIndex = raw.indexOf('\n---\n', 4)
  if (endIndex === -1) {
    return { body: raw, data: {} }
  }

  const block = raw.slice(4, endIndex)
  const body = raw.slice(endIndex + 5)
  const data = {}

  for (const line of block.split('\n')) {
    const separatorIndex = line.indexOf(':')
    if (separatorIndex === -1) {
      continue
    }

    const key = line.slice(0, separatorIndex).trim()
    const value = line.slice(separatorIndex + 1).trim()
    data[key] = value.replace(/^['"]|['"]$/g, '')
  }

  return { body, data }
}

export function bbcodeToMarkdown(input) {
  let output = String(input || '')

  output = output.replace(/\[b](.*?)\[\/b]/gis, '**$1**')
  output = output.replace(/\[i](.*?)\[\/i]/gis, '*$1*')
  output = output.replace(/\[u](.*?)\[\/u]/gis, '<u>$1</u>')
  output = output.replace(/\[quote](.*?)\[\/quote]/gis, '> $1')
  output = output.replace(/\[img](.*?)\[\/img]/gis, '![]($1)')
  output = output.replace(/\[url=(.*?)](.*?)\[\/url]/gis, '[$2]($1)')
  output = output.replace(/\[url](.*?)\[\/url]/gis, '[$1]($1)')
  output = output.replace(/\[list](.*?)\[\/list]/gis, (_, items) =>
    items.replace(/\[\*](.*?)(?=(\[\*])|$)/gis, '- $1\n')
  )
  output = output.replace(/\[h([1-6])](.*?)\[\/h\1]/gis, (_, level, text) => {
    return `${'#'.repeat(Number(level))} ${text}`
  })
  output = output.replace(/\[\/?(size|color|align|mask|subject|code).*?]/gis, '')
  output = output.replace(/\[(\/)?[a-z0-9=_-]+]/gis, '')

  return normalizeWhitespace(output)
}

export function htmlToMarkdown(input) {
  const root = parseHtml(String(input || ''))

  root.querySelectorAll('br').forEach((node) => {
    node.replaceWith('\n')
  })
  root.querySelectorAll('p').forEach((node) => {
    node.replaceWith(`${node.textContent.trim()}\n\n`)
  })
  root.querySelectorAll('blockquote').forEach((node) => {
    node.replaceWith(
      node.textContent
        .split('\n')
        .map((line) => `> ${line.trim()}`)
        .join('\n')
    )
  })
  root.querySelectorAll('strong,b').forEach((node) => {
    node.replaceWith(`**${node.textContent}**`)
  })
  root.querySelectorAll('em,i').forEach((node) => {
    node.replaceWith(`*${node.textContent}*`)
  })
  root.querySelectorAll('a').forEach((node) => {
    const href = node.getAttribute('href') || '#'
    node.replaceWith(`[${node.textContent.trim() || href}](${href})`)
  })
  root.querySelectorAll('img').forEach((node) => {
    const src = node.getAttribute('src') || ''
    const alt = node.getAttribute('alt') || ''
    node.replaceWith(src ? `![${alt}](${src})` : '')
  })
  root.querySelectorAll('li').forEach((node) => {
    node.replaceWith(`- ${node.textContent.trim()}\n`)
  })
  root.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((node) => {
    const level = Number(node.tagName.slice(1))
    node.replaceWith(`${'#'.repeat(level)} ${node.textContent.trim()}\n\n`)
  })

  return normalizeWhitespace(root.textContent)
}

export function yamlValue(value) {
  if (value === undefined || value === null) {
    return null
  }

  if (Array.isArray(value)) {
    return `[${value.map((entry) => yamlValue(entry)).filter(Boolean).join(', ')}]`
  }

  if (typeof value === 'boolean' || typeof value === 'number') {
    return String(value)
  }

  return `'${String(value).replace(/'/g, "''")}'`
}

export function renderFrontmatter(fields) {
  const lines = ['---']
  for (const [key, value] of Object.entries(fields)) {
    const rendered = yamlValue(value)
    if (rendered !== null) {
      lines.push(`${key}: ${rendered}`)
    }
  }
  lines.push('---', '')
  return lines.join('\n')
}

export function buildSourceFields(candidate, sourceType) {
  return {
    sourceId: candidate.sourceId,
    sourceImportedAt: new Date().toISOString(),
    sourceOriginalCreatedAt: candidate.sourceOriginalCreatedAt,
    sourceOriginalUpdatedAt: candidate.sourceOriginalUpdatedAt,
    sourceType,
    sourceUrl: candidate.sourceUrl
  }
}

export function renderLongformCandidate(candidate, sourceType) {
  const fields = {
    title: candidate.title,
    description: candidate.description,
    publishDate: candidate.publishDate,
    updatedDate: candidate.updatedDate,
    tags: candidate.tags || [],
    language: candidate.language || 'zh',
    draft: candidate.draft ?? false,
    comment: candidate.comment ?? true,
    ...buildSourceFields(candidate, sourceType)
  }

  if (candidate.section === 'blog') {
    fields.category = candidate.category || 'essay'
  } else {
    fields.series = candidate.series
    fields.notebook = candidate.notebook
    fields.status = candidate.status
    fields.aliases = candidate.aliases || []
  }

  const body = normalizeWhitespace(candidate.body || '')
  return `${renderFrontmatter(fields)}${body}\n`
}

export function renderMomentCandidate(candidate, sourceType) {
  const fields = {
    title: candidate.title,
    description: candidate.description,
    publishDate: candidate.publishDate,
    updatedDate: candidate.updatedDate,
    tags: candidate.tags || [],
    language: candidate.language || 'zh',
    draft: candidate.draft ?? false,
    comment: candidate.comment ?? false,
    kind: candidate.kind || 'status',
    workLink: candidate.workLink,
    workTitle: candidate.workTitle,
    ...buildSourceFields(candidate, sourceType)
  }

  const body = normalizeWhitespace(candidate.body || candidate.description || '')
  return `${renderFrontmatter(fields)}${body}\n`
}

export function getTargetPath(section, slug) {
  return path.join(CONTENT_ROOTS[section], slug, 'index.md')
}

export async function writeCandidate(candidate, sourceType, args) {
  const targetPath = getTargetPath(candidate.section, candidate.slug)
  const targetExists = await exists(targetPath)

  if (targetExists && !args.overwrite) {
    return { status: 'skipped', targetPath }
  }

  if (args.dryRun) {
    return {
      status: targetExists ? 'would-update' : 'would-create',
      targetPath
    }
  }

  await fs.mkdir(path.dirname(targetPath), { recursive: true })
  const content =
    candidate.section === 'moments'
      ? renderMomentCandidate(candidate, sourceType)
      : renderLongformCandidate(candidate, sourceType)

  await fs.writeFile(targetPath, content, 'utf8')
  return { status: targetExists ? 'updated' : 'created', targetPath }
}

export function createRunContext(sourceType, args) {
  return {
    args,
    review: [],
    sourceType,
    summary: {
      created: 0,
      failed: 0,
      reviewed: 0,
      scanned: 0,
      skipped: 0,
      updated: 0,
      wouldCreate: 0,
      wouldUpdate: 0
    },
    warnings: []
  }
}

export async function writeRunArtifacts(context, entries) {
  await ensureImportWorkspace()

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const baseName = context.args.reportName || `${context.sourceType}-${timestamp}`
  const reportJsonPath = path.join(IMPORT_ROOT, 'reports', `${baseName}.json`)
  const reportMdPath = path.join(IMPORT_ROOT, 'reports', `${baseName}.md`)
  const reviewPath = path.join(IMPORT_ROOT, 'review', `${baseName}.json`)
  const statePath = path.join(IMPORT_ROOT, 'state', `${context.sourceType}.last-run.json`)

  const reportPayload = {
    args: context.args,
    entries,
    generatedAt: new Date().toISOString(),
    review: context.review,
    sourceType: context.sourceType,
    summary: context.summary,
    warnings: context.warnings
  }

  const markdownLines = [
    `# 导入报告：${context.sourceType}`,
    '',
    `- 生成时间：${reportPayload.generatedAt}`,
    `- Dry run：${context.args.dryRun ? '是' : '否'}`,
    `- 输入目录：${context.args.input || '（缺失）'}`,
    '',
    '## 摘要',
    '',
    `- 扫描文件：${context.summary.scanned}`,
    `- 将创建：${context.summary.wouldCreate}`,
    `- 将更新：${context.summary.wouldUpdate}`,
    `- 已创建：${context.summary.created}`,
    `- 已更新：${context.summary.updated}`,
    `- 已跳过：${context.summary.skipped}`,
    `- 人工审核队列：${context.summary.reviewed}`,
    `- 失败：${context.summary.failed}`,
    ''
  ]

  if (entries.length > 0) {
    markdownLines.push('## 条目', '')
    for (const entry of entries) {
      markdownLines.push(
        `- [${formatImportStatus(entry.status)}] ${entry.title || entry.slug || entry.sourcePath || '未命名'} -> ${formatImportSection(entry.section)} (${entry.targetPath || '无目标文件'})`
      )
    }
    markdownLines.push('')
  }

  if (context.review.length > 0) {
    markdownLines.push('## 人工审核队列', '')
    for (const item of context.review) {
      markdownLines.push(`- ${formatImportReason(item.reason)}: ${item.title || item.slug || item.sourcePath}`)
    }
    markdownLines.push('')
  }

  if (context.warnings.length > 0) {
    markdownLines.push('## 警告', '')
    for (const warning of context.warnings) {
      markdownLines.push(`- ${formatImportWarning(warning)}`)
    }
    markdownLines.push('')
  }

  await fs.writeFile(reportJsonPath, JSON.stringify(reportPayload, null, 2), 'utf8')
  await fs.writeFile(reportMdPath, markdownLines.join('\n'), 'utf8')
  await fs.writeFile(statePath, JSON.stringify(reportPayload.summary, null, 2), 'utf8')

  if (context.review.length > 0) {
    await fs.writeFile(reviewPath, JSON.stringify(context.review, null, 2), 'utf8')
  }

  return {
    reportJsonPath,
    reportMdPath,
    reviewPath: context.review.length > 0 ? reviewPath : null
  }
}

export function pickFirst(...values) {
  return values.find((value) => {
    return value !== undefined && value !== null && String(value).trim() !== ''
  })
}

export function toArray(value) {
  if (!value) {
    return []
  }
  return Array.isArray(value) ? value : [value]
}

export function normalizeTags(value) {
  return toArray(value)
    .flatMap((entry) => String(entry).split(','))
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
}

export function formatImportStatus(status) {
  const labels = {
    created: '已创建',
    failed: '失败',
    review: '待人工审核',
    skipped: '已跳过',
    updated: '已更新',
    'would-create': '将创建',
    'would-update': '将更新'
  }

  return labels[status] || status || '未知状态'
}

export function formatImportSection(section) {
  const labels = {
    blog: '博客',
    moments: '动态',
    notes: '笔记'
  }

  return labels[section] || section || '未知分区'
}

export function formatImportReason(reason) {
  const labels = {
    'long-qzone-status': 'QQ 空间长说说，需人工确认去向'
  }

  return labels[reason] || reason || '未分类原因'
}

export function formatImportWarning(warning) {
  const labels = {
    'images-detected-but-not-imported-yet': '检测到图片，但图片本地化尚未实现',
    'missing-content': '未检测到正文',
    'missing-publish-date': '未检测到发布时间，使用了回退值',
    'no-images-detected': '未检测到图片'
  }

  return labels[warning] || warning || '未分类警告'
}
