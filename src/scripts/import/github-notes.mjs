import path from 'node:path'

import {
  createRunContext,
  extractFrontmatter,
  makeDescription,
  makeSlug,
  normalizeDate,
  normalizeTags,
  parseImportArgs,
  readText,
  walkFiles,
  writeCandidate,
  writeRunArtifacts
} from './shared/core.mjs'

const args = parseImportArgs(process.argv.slice(2), {
  section: 'notes'
})

if (!args.input) {
  throw new Error('github-notes import requires --input <directory>.')
}

const context = createRunContext('github-notes', args)
const files = await walkFiles(args.input, ['.md', '.mdx'])
const selectedFiles = args.limit ? files.slice(0, args.limit) : files
const entries = []

for (const filePath of selectedFiles) {
  context.summary.scanned += 1

  try {
    const raw = await readText(filePath)
    const { body, data } = extractFrontmatter(raw)
    const relativePath = path.relative(args.input, filePath)
    const stem = path.basename(filePath, path.extname(filePath))
    const title = data.title || stem.replace(/^readme$/i, path.basename(path.dirname(filePath)))
    const slug = makeSlug(title, relativePath)
    const section = args.section === 'blog' ? 'blog' : 'notes'
    const candidate = {
      aliases: [],
      body: body.trim() || raw.trim(),
      category: section === 'blog' ? args.category || 'tech' : undefined,
      comment: true,
      description: data.description || makeDescription(body || raw),
      draft: false,
      language: 'zh',
      notebook: path.dirname(relativePath) === '.' ? undefined : path.dirname(relativePath),
      publishDate: normalizeDate(data.publishDate || data.date),
      section,
      slug,
      sourceId: relativePath,
      sourceOriginalUpdatedAt: normalizeDate(data.updatedDate || data.lastmod),
      sourceType: 'github-notes',
      sourceUrl: undefined,
      status: section === 'notes' ? 'seedling' : undefined,
      tags: normalizeTags(data.tags),
      title
    }

    const targetPath = path.relative(process.cwd(), path.join('src/content', section === 'blog' ? 'blogs' : 'notes', slug, 'index.md'))
    const writeResult = await writeCandidate(candidate, 'github-notes', args)
    entries.push({ sourcePath: relativePath, status: writeResult.status, section, slug, targetPath })

    if (writeResult.status === 'created') context.summary.created += 1
    if (writeResult.status === 'updated') context.summary.updated += 1
    if (writeResult.status === 'skipped') context.summary.skipped += 1
    if (writeResult.status === 'would-create') context.summary.wouldCreate += 1
    if (writeResult.status === 'would-update') context.summary.wouldUpdate += 1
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
console.log(`github-notes report: ${artifacts.reportMdPath}`)
