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

function normalizeReview(record, fallbackId) {
  const title = pickFirst(record.title, record.workTitle, record.subject, fallbackId)
  const body = pickFirst(record.comment, record.content, record.review, record.summary, '')
  return {
    body,
    comment: false,
    description: makeDescription(body || title),
    kind: 'review',
    language: 'zh',
    publishDate: normalizeDate(pickFirst(record.publishDate, record.collectDate, record.date)),
    section: 'moments',
    slug: makeSlug(`${title}-${fallbackId}`, fallbackId),
    sourceId: String(pickFirst(record.id, fallbackId)),
    sourceOriginalCreatedAt: normalizeDate(pickFirst(record.publishDate, record.collectDate, record.date)),
    sourceUrl: pickFirst(record.url, record.link),
    tags: normalizeTags(record.tags).concat(['bangumi-import']),
    title: undefined,
    workLink: pickFirst(record.workLink, record.subjectUrl, record.url),
    workTitle: title
  }
}

const args = parseImportArgs(process.argv.slice(2))

if (!args.input) {
  throw new Error('bangumi-reviews import requires --input <directory>.')
}

const context = createRunContext('bangumi-reviews', args)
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
      records = [
        {
          comment: htmlToMarkdown(html),
          id: relativePath,
          subject: path.basename(filePath, ext)
        }
      ]
      context.warnings.push(`HTML review fallback used for ${relativePath}; cover extraction still needs a structured export.`)
    }

    for (const [index, record] of records.entries()) {
      const candidate = normalizeReview(record, `${relativePath}#${index}`)
      const writeResult = await writeCandidate(candidate, 'bangumi-reviews', args)
      entries.push({
        section: candidate.section,
        slug: candidate.slug,
        sourcePath: relativePath,
        status: writeResult.status,
        targetPath: writeResult.targetPath,
        title: candidate.workTitle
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
console.log(`bangumi-reviews report: ${artifacts.reportMdPath}`)
