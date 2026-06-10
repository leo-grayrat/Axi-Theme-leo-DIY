import path from 'node:path'

import {
  bbcodeToMarkdown,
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

function normalizeRecord(record, fallbackId) {
  const title = pickFirst(record.title, record.subject, record.name, fallbackId)
  const rawBody = pickFirst(record.markdown, record.content, record.html, record.body, record.summary, '')
  const body = record.bbcode ? bbcodeToMarkdown(record.bbcode) : record.html ? htmlToMarkdown(record.html) : rawBody

  return {
    body,
    category: 'bangumi',
    comment: true,
    description: pickFirst(record.description, makeDescription(body), 'Imported Bangumi blog entry.'),
    language: 'zh',
    publishDate: normalizeDate(pickFirst(record.publishDate, record.createdAt, record.date)),
    section: 'blog',
    slug: makeSlug(title, fallbackId),
    sourceId: String(pickFirst(record.id, fallbackId)),
    sourceOriginalCreatedAt: normalizeDate(pickFirst(record.publishDate, record.createdAt, record.date)),
    sourceOriginalUpdatedAt: normalizeDate(pickFirst(record.updatedAt, record.modifiedAt, record.date)),
    sourceUrl: pickFirst(record.url, record.link),
    tags: normalizeTags(record.tags).concat(['bangumi-import']),
    title
  }
}

const args = parseImportArgs(process.argv.slice(2))

if (!args.input) {
  throw new Error('bangumi-blogs import requires --input <directory>.')
}

const context = createRunContext('bangumi-blogs', args)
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
          content: htmlToMarkdown(html),
          html,
          id: relativePath,
          title: path.basename(filePath, ext)
        }
      ]
    }

    for (const [index, record] of records.entries()) {
      const candidate = normalizeRecord(record, `${relativePath}#${index}`)
      const writeResult = await writeCandidate(candidate, 'bangumi-blogs', args)
      entries.push({
        section: candidate.section,
        slug: candidate.slug,
        sourcePath: relativePath,
        status: writeResult.status,
        targetPath: writeResult.targetPath,
        title: candidate.title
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
console.log(`bangumi-blogs report: ${artifacts.reportMdPath}`)
