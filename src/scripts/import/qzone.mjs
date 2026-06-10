import fs from 'node:fs/promises'
import path from 'node:path'

import {
  createRunContext,
  makeDescription,
  makeSlug,
  normalizeDate,
  normalizeTags,
  parseImportArgs,
  readJson,
  walkFiles,
  writeCandidate,
  writeRunArtifacts
} from './shared/core.mjs'

const REVIEW_THRESHOLD = 280

function isStandardizedRecord(record) {
  return (
    record &&
    typeof record === 'object' &&
    typeof record.content === 'string' &&
    typeof record.publishDate === 'string' &&
    typeof record.rawRef === 'string' &&
    typeof record.rawType === 'string'
  )
}

function resolveStandardizedDir(inputPath) {
  return path.basename(inputPath) === 'standardized' ? inputPath : path.join(inputPath, 'standardized')
}

function normalizeStatus(record, fallbackId) {
  const body = record.content.trim()
  const sourceId = String(record.id || fallbackId)

  return {
    body,
    comment: false,
    description: makeDescription(body),
    kind: 'status',
    language: 'zh',
    publishDate: normalizeDate(record.publishDate),
    section: 'moments',
    slug: makeSlug(`qzone-${sourceId}`, fallbackId),
    sourceId,
    sourceOriginalCreatedAt: normalizeDate(record.publishDate),
    sourceOriginalUpdatedAt: record.rawCapturedAt ? normalizeDate(record.rawCapturedAt) : undefined,
    sourceUrl: record.sourceUrl || undefined,
    tags: normalizeTags(record.tags).concat(['qzone-import']),
    title: undefined,
    workTitle: undefined
  }
}

async function ensureStandardizedDir(standardizedDir) {
  try {
    const stats = await fs.stat(standardizedDir)
    return stats.isDirectory()
  } catch {
    return false
  }
}

function buildDetailSection(entries) {
  const lines = ['## Qzone Details', '']

  for (const entry of entries) {
    lines.push(`### ${entry.slug || entry.sourcePath || 'untitled'}`, '')
    lines.push(`- Status: ${entry.status}`)
    lines.push(`- Publish date: ${entry.publishDate || '(missing)'}`)
    lines.push(`- Raw ref: ${entry.rawRef || '(missing)'}`)
    lines.push(`- Image count: ${entry.imageCount ?? 0}`)
    lines.push(`- Image order: ${entry.imageOrder || '(none)'}`)
    if (entry.warnings?.length) {
      lines.push(`- Warnings: ${entry.warnings.join(', ')}`)
    }
    lines.push('')
  }

  return lines.join('\n')
}

const args = parseImportArgs(process.argv.slice(2))

if (!args.input) {
  throw new Error('qzone import requires --input <directory>.')
}

const standardizedDir = resolveStandardizedDir(args.input)
if (!(await ensureStandardizedDir(standardizedDir))) {
  throw new Error(`qzone import requires standardized samples under ${standardizedDir}. Run import:qzone-samples first.`)
}

const context = createRunContext('qzone', args)
const files = await walkFiles(standardizedDir, ['.json'])
const selectedFiles = args.limit ? files.slice(0, args.limit) : files
const entries = []

for (const filePath of selectedFiles) {
  context.summary.scanned += 1

  try {
    const relativePath = path.relative(args.input, filePath)
    const parsed = await readJson(filePath)
    const records = Array.isArray(parsed) ? parsed : Array.isArray(parsed.items) ? parsed.items : [parsed]

    for (const [index, record] of records.entries()) {
      if (!isStandardizedRecord(record)) {
        throw new Error(`Non-standardized qzone record found in ${relativePath}#${index}.`)
      }

      const candidate = normalizeStatus(record, `${relativePath}#${index}`)
      const imageList = Array.isArray(record.images)
        ? record.images
            .map((image) => {
              if (typeof image === 'string') return image.trim()
              return String(image?.src || '').trim()
            })
            .filter(Boolean)
        : []

      const warnings = []
      if (imageList.length > 0) {
        warnings.push('images-detected-but-not-imported-yet')
        context.warnings.push(
          `Images detected for ${candidate.sourceId}; image localization is not implemented yet, so the report keeps the order but the content file stays text-only.`
        )
      }

      if ((candidate.body || '').length > REVIEW_THRESHOLD) {
        context.summary.reviewed += 1
        context.review.push({
          reason: 'long-qzone-status',
          slug: candidate.slug,
          sourcePath: relativePath,
          title: candidate.description
        })
        entries.push({
          imageCount: imageList.length,
          imageOrder: imageList.join(' | '),
          publishDate: candidate.publishDate,
          rawRef: record.rawRef,
          section: candidate.section,
          slug: candidate.slug,
          sourcePath: relativePath,
          status: 'review',
          title: candidate.description,
          warnings
        })
        continue
      }

      const writeResult = await writeCandidate(candidate, 'qzone', args)
      entries.push({
        imageCount: imageList.length,
        imageOrder: imageList.join(' | '),
        publishDate: candidate.publishDate,
        rawRef: record.rawRef,
        section: candidate.section,
        slug: candidate.slug,
        sourcePath: relativePath,
        status: writeResult.status,
        targetPath: writeResult.targetPath,
        title: candidate.description,
        warnings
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
const detailSection = buildDetailSection(entries)
await fs.appendFile(artifacts.reportMdPath, `\n${detailSection}\n`, 'utf8')
console.log(`qzone report: ${artifacts.reportMdPath}`)
