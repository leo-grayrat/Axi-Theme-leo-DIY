import path from 'node:path'

import {
  createRunContext,
  htmlToMarkdown,
  makeDescription,
  makeSlug,
  normalizeDate,
  normalizeTags,
  parseImportArgs,
  pickFirst,
  readJson,
  readText,
  walkFiles,
  writeCandidate,
  writeRunArtifacts
} from './shared/core.mjs'

const REVIEW_THRESHOLD = 280

function normalizeStatus(record, fallbackId) {
  const body = pickFirst(record.content, record.text, record.summary, '')
  return {
    body,
    comment: false,
    description: makeDescription(body),
    kind: 'status',
    language: 'zh',
    publishDate: normalizeDate(pickFirst(record.publishDate, record.createdAt, record.date)),
    section: 'moments',
    slug: makeSlug(`qzone-${fallbackId}`, fallbackId),
    sourceId: String(pickFirst(record.id, fallbackId)),
    sourceOriginalCreatedAt: normalizeDate(pickFirst(record.publishDate, record.createdAt, record.date)),
    sourceUrl: pickFirst(record.url, record.link),
    tags: normalizeTags(record.tags).concat(['qzone-import']),
    title: undefined,
    workTitle: undefined
  }
}

const args = parseImportArgs(process.argv.slice(2))

if (!args.input) {
  throw new Error('qzone import requires --input <directory>.')
}

const context = createRunContext('qzone', args)
const files = await walkFiles(args.input, ['.json', '.html', '.htm'])
const selectedFiles = args.limit ? files.slice(0, args.limit) : files
const entries = []

for (const filePath of selectedFiles) {
  context.summary.scanned += 1

  try {
    const ext = path.extname(filePath).toLowerCase()
    const relativePath = path.relative(args.input, filePath)
    let records = []

    if (ext === '.json') {
      const parsed = await readJson(filePath)
      if (Array.isArray(parsed)) {
        records = parsed
      } else if (Array.isArray(parsed.items)) {
        records = parsed.items
      } else {
        records = [parsed]
      }
    } else {
      const html = await readText(filePath)
      records = [{ content: htmlToMarkdown(html), id: relativePath }]
      context.warnings.push(`HTML qzone fallback used for ${relativePath}; structured JSON export is still recommended.`)
    }

    for (const [index, record] of records.entries()) {
      const candidate = normalizeStatus(record, `${relativePath}#${index}`)

      if ((candidate.body || '').length > REVIEW_THRESHOLD) {
        context.summary.reviewed += 1
        context.review.push({
          reason: 'long-qzone-status',
          slug: candidate.slug,
          sourcePath: relativePath,
          title: candidate.description
        })
        entries.push({
          section: candidate.section,
          slug: candidate.slug,
          sourcePath: relativePath,
          status: 'review',
          title: candidate.description
        })
        continue
      }

      const writeResult = await writeCandidate(candidate, 'qzone', args)
      entries.push({
        section: candidate.section,
        slug: candidate.slug,
        sourcePath: relativePath,
        status: writeResult.status,
        targetPath: writeResult.targetPath,
        title: candidate.description
      })

      if (writeResult.status === 'created') context.summary.created += 1
      if (writeResult.status === 'updated') context.summary.updated += 1
      if (writeResult.status === 'skipped') context.summary.skipped += 1
      if (writeResult.status === 'would-create') context.summary.wouldCreate += 1
      if (writeResult.status === 'would-update') context.summary.wouldUpdate += 1
    }
  } catch (error) {
    context.summary.failed += 1
    entries.push({
      message: error instanceof Error ? error.message : String(error),
      sourcePath: filePath,
      status: 'failed'
    })
  }
}

const artifacts = await writeRunArtifacts(context, entries)
console.log(`qzone report: ${artifacts.reportMdPath}`)
