import fs from 'node:fs/promises'
import path from 'node:path'

import {
  IMPORT_ROOT,
  ensureImportWorkspace,
  formatImportWarning,
  hashText,
  htmlToMarkdown,
  makeDescription,
  normalizeDate,
  normalizeWhitespace,
  parseImportArgs,
  readJson,
  readText,
  walkFiles
} from './shared/core.mjs'

const SAMPLE_EXTENSIONS = ['.json', '.har', '.html', '.htm']
const REVIEW_THRESHOLD = 280
const IMAGE_ARRAY_KEYS = ['images', 'imgs', 'photos', 'pictures', 'pics', 'piclist', 'photolist']
const IMAGE_URL_KEYS = ['src', 'url', 'originurl', 'origin_url', 'picurl', 'pic_url', 'raw', 'downloadurl']
const BODY_KEYS = ['content', 'text', 'summary', 'message', 'msg', 'body', 'html', 'detail', 'desc']
const DATE_KEYS = [
  'publishdate',
  'publishedat',
  'createdat',
  'createdtime',
  'createtime',
  'date',
  'time',
  'posttime',
  'publishtime',
  'created'
]
const ID_KEYS = ['id', 'tid', 'feedid', 'unikey', 'postid', 'blogid']
const URL_KEYS = ['url', 'link', 'jumpurl', 'detailurl', 'shareurl']

function lowerKeyMap(record) {
  const map = new Map()
  for (const key of Object.keys(record || {})) {
    map.set(key.toLowerCase(), key)
  }
  return map
}

function deepFindFirst(value, keys) {
  const seen = new Set()
  const wanted = new Set(keys.map((key) => key.toLowerCase()))
  const queue = [value]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current || typeof current !== 'object') continue
    if (seen.has(current)) continue
    seen.add(current)

    if (Array.isArray(current)) {
      queue.push(...current)
      continue
    }

    const keyMap = lowerKeyMap(current)
    for (const target of wanted) {
      const realKey = keyMap.get(target)
      if (realKey) {
        const candidate = current[realKey]
        if (candidate !== undefined && candidate !== null && String(candidate).trim() !== '') {
          return candidate
        }
      }
    }

    queue.push(...Object.values(current))
  }

  return undefined
}

function looksLikeHtml(value) {
  return /<[^>]+>/.test(String(value || ''))
}

function looksLikeImageUrl(value) {
  const text = String(value || '').trim()
  if (!text) return false
  if (/^data:image\//i.test(text)) return true
  if (!/^https?:\/\//i.test(text)) return false
  return /\.(jpg|jpeg|png|gif|webp|bmp|avif)(?:[?#].*)?$/i.test(text) || /photo|pic|image/i.test(text)
}

function pushImage(results, seen, src, context = {}) {
  const normalized = String(src || '').trim()
  if (!normalized || !looksLikeImageUrl(normalized) || seen.has(normalized)) {
    return
  }

  seen.add(normalized)
  results.push({
    order: results.length + 1,
    src: normalized,
    ...context
  })
}

function collectImages(value, results = [], seen = new Set()) {
  if (!value) return results

  if (typeof value === 'string') {
    if (looksLikeHtml(value)) {
      const matches = value.match(/<img\b[^>]*src=["']?([^"'\s>]+)["']?[^>]*>/gi) || []
      for (const match of matches) {
        const srcMatch = match.match(/src=["']?([^"'\s>]+)["']?/i)
        if (srcMatch?.[1]) {
          pushImage(results, seen, srcMatch[1], { from: 'html' })
        }
      }
    }
    return results
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectImages(item, results, seen)
    }
    return results
  }

  if (typeof value !== 'object') {
    return results
  }

  const entries = Object.entries(value)
  const keyMap = lowerKeyMap(value)

  for (const key of IMAGE_ARRAY_KEYS) {
    const realKey = keyMap.get(key)
    if (realKey) {
      collectImages(value[realKey], results, seen)
    }
  }

  for (const key of IMAGE_URL_KEYS) {
    const realKey = keyMap.get(key)
    if (realKey) {
      const candidate = value[realKey]
      if (typeof candidate === 'string') {
        pushImage(results, seen, candidate)
      }
    }
  }

  for (const [, nested] of entries) {
    if (nested && typeof nested === 'object') {
      collectImages(nested, results, seen)
    }
  }

  return results
}

function pickContent(record) {
  const direct = deepFindFirst(record, BODY_KEYS)
  if (direct === undefined) {
    return ''
  }

  if (typeof direct === 'string') {
    return looksLikeHtml(direct) ? htmlToMarkdown(direct) : normalizeWhitespace(direct)
  }

  return normalizeWhitespace(JSON.stringify(direct))
}

function unwrapRecords(payload) {
  if (Array.isArray(payload)) return payload
  if (!payload || typeof payload !== 'object') return [payload]

  const candidates = [payload.items, payload.list, payload.msglist, payload.feeds, payload.posts, payload.data]
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate
    }
  }

  if (payload.data && typeof payload.data === 'object') {
    for (const key of ['items', 'list', 'msglist', 'feeds', 'posts']) {
      if (Array.isArray(payload.data[key])) {
        return payload.data[key]
      }
    }
  }

  return [payload]
}

function decodeHarText(content) {
  const text = String(content?.text || '')
  if (!text) return ''
  if (content?.encoding === 'base64') {
    return Buffer.from(text, 'base64').toString('utf8')
  }
  return text
}

function normalizeStandardRecord(record, meta) {
  const content = normalizeWhitespace(record.content || '')
  const publishDate = normalizeDate(record.publishDate || record.sourceOriginalCreatedAt || meta.capturedAt)
  const idSeed = record.id || `${meta.rawRef}:${content}:${publishDate}`
  const images = Array.isArray(record.images)
    ? record.images
        .map((image, index) => {
          if (typeof image === 'string') {
            return { order: index + 1, src: image.trim() }
          }
          return {
            order: Number(image.order) || index + 1,
            src: String(image.src || '').trim()
          }
        })
        .filter((image) => image.src)
    : []

  return {
    content,
    id: String(record.id || `qzone-${hashText(String(idSeed)).slice(0, 12)}`),
    images,
    publishDate,
    rawCapturedAt: normalizeDate(record.rawCapturedAt || meta.capturedAt),
    rawRef: record.rawRef || meta.rawRef,
    rawType: record.rawType || meta.rawType,
    sourceUrl: record.sourceUrl || record.url || meta.sourceUrl || '',
    screenshotRefs: Array.isArray(record.screenshotRefs) ? record.screenshotRefs : meta.screenshotRefs,
    noteRef: record.noteRef || meta.noteRef || null,
    warnings: Array.isArray(record.warnings) ? record.warnings : []
  }
}

function parseUnknownRecord(record, meta) {
  const content = pickContent(record)
  const publishRaw = deepFindFirst(record, DATE_KEYS)
  const sourceUrl = String(deepFindFirst(record, URL_KEYS) || meta.sourceUrl || '')
  const idRaw = deepFindFirst(record, ID_KEYS)
  const images = collectImages(record)
  const warnings = []

  if (!content) warnings.push('missing-content')
  if (!publishRaw) warnings.push('missing-publish-date')
  if (images.length === 0) warnings.push('no-images-detected')

  const publishDate = normalizeDate(publishRaw || meta.capturedAt)
  const idSeed = `${meta.rawRef}:${idRaw || content}:${publishDate}`

  return {
    content,
    id: String(idRaw || `qzone-${hashText(idSeed).slice(0, 12)}`),
    images,
    publishDate,
    rawCapturedAt: normalizeDate(meta.capturedAt),
    rawRef: meta.rawRef,
    rawType: meta.rawType,
    sourceUrl,
    screenshotRefs: meta.screenshotRefs,
    noteRef: meta.noteRef,
    warnings
  }
}

async function fileMtime(filePath) {
  const stats = await fs.stat(filePath)
  return stats.mtime.toISOString()
}

async function loadScreenshots(baseName, screenshotDir) {
  try {
    const entries = await fs.readdir(screenshotDir)
    return entries.filter((entry) => path.parse(entry).name === baseName).sort()
  } catch {
    return []
  }
}

async function loadNoteRef(baseName, notesDir) {
  try {
    const entries = await fs.readdir(notesDir)
    const matched = entries.find((entry) => path.parse(entry).name === baseName)
    return matched || null
  } catch {
    return null
  }
}

async function parseRequestFile(filePath, inputRoot, screenshotDir, notesDir) {
  const relativePath = path.relative(inputRoot, filePath)
  const ext = path.extname(filePath).toLowerCase()
  const baseName = path.parse(filePath).name
  const capturedAt = await fileMtime(filePath)
  const screenshotRefs = await loadScreenshots(baseName, screenshotDir)
  const noteRef = await loadNoteRef(baseName, notesDir)

  if (ext === '.har') {
    const har = await readJson(filePath)
    const entries = Array.isArray(har?.log?.entries) ? har.log.entries : []
    const normalized = []

    for (const [entryIndex, entry] of entries.entries()) {
      const sourceUrl = entry?.request?.url || ''
      const text = decodeHarText(entry?.response?.content)
      if (!text.trim()) continue

      try {
        const payload = JSON.parse(text)
        const records = unwrapRecords(payload)
        for (const [recordIndex, record] of records.entries()) {
          const rawRef = `${relativePath}#entry-${entryIndex}-${recordIndex}`
          normalized.push(
            parseUnknownRecord(record, {
              capturedAt: entry?.startedDateTime || capturedAt,
              noteRef,
              rawRef,
              rawType: 'har-entry',
              screenshotRefs,
              sourceUrl
            })
          )
        }
      } catch {
        const rawRef = `${relativePath}#entry-${entryIndex}`
        normalized.push(
          parseUnknownRecord(
            { content: htmlToMarkdown(text), html: text },
            {
              capturedAt: entry?.startedDateTime || capturedAt,
              noteRef,
              rawRef,
              rawType: 'har-entry',
              screenshotRefs,
              sourceUrl
            }
          )
        )
      }
    }

    return normalized
  }

  if (ext === '.html' || ext === '.htm') {
    const html = await readText(filePath)
    return [
      parseUnknownRecord(
        { content: htmlToMarkdown(html), html },
        {
          capturedAt,
          noteRef,
          rawRef: relativePath,
          rawType: 'html-fragment',
          screenshotRefs,
          sourceUrl: ''
        }
      )
    ]
  }

  const payload = await readJson(filePath)
  const records = unwrapRecords(payload)
  const rawType = payload?.rawType === 'api-json' ? 'api-json' : 'api-json'

  return records.map((record, index) => {
    const rawRef = `${relativePath}#${index}`
    if (record?.rawType && record?.content && record?.publishDate) {
      return normalizeStandardRecord(record, {
        capturedAt,
        noteRef,
        rawRef,
        rawType,
        screenshotRefs,
        sourceUrl: payload?.sourceUrl || ''
      })
    }

    return parseUnknownRecord(record, {
      capturedAt,
      noteRef,
      rawRef,
      rawType,
      screenshotRefs,
      sourceUrl: payload?.sourceUrl || ''
    })
  })
}

function renderGuide(relativeInputPath) {
  return `# QQ 空间样本工作区

这个目录用于基于样本的 QQ 空间验证流程。

约定的子目录：

- requests/: 原始 API JSON、HAR 文件、保存下来的响应体或 HTML 片段
- screenshots/: 与请求同时保存的页面截图
- notes/: 对每个样本的简短说明
- standardized/: 脚本生成的标准化 JSON

建议下一步执行：

\`npm run import:qzone-samples -- --input ${relativeInputPath}\`
`
}

function renderReport(entries, args, standardizedPath) {
  const lines = [
    '# QQ 空间样本验证报告',
    '',
    `- 生成时间：${new Date().toISOString()}`,
    `- 输入目录：${args.input}`,
    `- 标准化输出：${standardizedPath}`,
    '',
    '## 摘要',
    '',
    `- 样本条数：${entries.length}`,
    `- 需要人工复核：${entries.filter((entry) => entry.review).length}`,
    `- 检测到图片：${entries.filter((entry) => entry.images.length > 0).length}`,
    `- 发布时间使用回退值：${entries.filter((entry) => entry.warnings.includes('missing-publish-date')).length}`,
    ''
  ]

  if (entries.length > 0) {
    lines.push('## 样本详情', '')
    for (const entry of entries) {
      lines.push(`### ${entry.id}`, '')
      lines.push(`- 原始类型：${entry.rawType}`)
      lines.push(`- 原始引用：${entry.rawRef}`)
      lines.push(`- 发布时间：${entry.publishDate}`)
      lines.push(`- 图片数量：${entry.images.length}`)
      lines.push(`- 图片顺序：${entry.images.map((image) => image.src).join(' | ') || '（无）'}`)
      lines.push(`- 截图文件：${entry.screenshotRefs.join(', ') || '（无）'}`)
      lines.push(`- 备注文件：${entry.noteRef || '（无）'}`)
      lines.push(`- 是否进入人工复核：${entry.review ? '是' : '否'}`)
      lines.push(`- 摘要：${makeDescription(entry.content || '导入内容为空。')}`)
      if (entry.warnings.length > 0) {
        lines.push(`- 警告：${entry.warnings.map((warning) => formatImportWarning(warning)).join('；')}`)
      }
      lines.push('')
    }
  }

  return lines.join('\n')
}

const args = parseImportArgs(process.argv.slice(2))

if (!args.input) {
  throw new Error('qzone-samples requires --input <directory>.')
}

const requestDir = path.join(args.input, 'requests')
const screenshotDir = path.join(args.input, 'screenshots')
const notesDir = path.join(args.input, 'notes')
const standardDir = path.join(args.input, 'standardized')
const guidePath = path.join(standardDir, 'README.md')

await ensureImportWorkspace()
await Promise.all([
  fs.mkdir(requestDir, { recursive: true }),
  fs.mkdir(screenshotDir, { recursive: true }),
  fs.mkdir(notesDir, { recursive: true }),
  fs.mkdir(standardDir, { recursive: true })
])

const relativeInputPath = path.relative(IMPORT_ROOT, args.input) || 'imports/raw/qzone'
await fs.writeFile(guidePath, renderGuide(relativeInputPath), 'utf8')

const requestFiles = await walkFiles(requestDir, SAMPLE_EXTENSIONS)
const legacyRootFiles = (await walkFiles(args.input, SAMPLE_EXTENSIONS)).filter((filePath) => {
  const relativePath = path.relative(args.input, filePath)
  return !relativePath.startsWith(`requests${path.sep}`) && !relativePath.startsWith(`standardized${path.sep}`)
})
const selectedFiles = [...new Set([...requestFiles, ...legacyRootFiles])]
const limitedFiles = args.limit ? selectedFiles.slice(0, args.limit) : selectedFiles

const normalizedEntries = []
for (const filePath of limitedFiles) {
  const parsedEntries = await parseRequestFile(filePath, args.input, screenshotDir, notesDir)
  for (const entry of parsedEntries) {
    normalizedEntries.push({
      ...entry,
      review: entry.content.length > REVIEW_THRESHOLD
    })
  }
}

const standardizedPayload = normalizedEntries.map((entry) => ({
  id: entry.id,
  publishDate: entry.publishDate,
  content: entry.content,
  images: entry.images,
  sourceUrl: entry.sourceUrl,
  rawType: entry.rawType,
  rawCapturedAt: entry.rawCapturedAt,
  rawRef: entry.rawRef
}))

const standardizedPath = path.join(standardDir, `${args.reportName || 'qzone-standardized'}.json`)
await fs.writeFile(standardizedPath, JSON.stringify(standardizedPayload, null, 2), 'utf8')

const reportBaseName = args.reportName || 'qzone-samples'
const reportJsonPath = path.join(IMPORT_ROOT, 'reports', `${reportBaseName}.json`)
const reportMdPath = path.join(IMPORT_ROOT, 'reports', `${reportBaseName}.md`)
const reportPayload = {
  args,
  entries: normalizedEntries,
  generatedAt: new Date().toISOString(),
  standardizedPath
}

await fs.writeFile(reportJsonPath, JSON.stringify(reportPayload, null, 2), 'utf8')
await fs.writeFile(reportMdPath, renderReport(normalizedEntries, args, standardizedPath), 'utf8')

console.log(`QQ 空间标准化样本已生成：${standardizedPath}`)
console.log(`QQ 空间验证报告已生成：${reportMdPath}`)
