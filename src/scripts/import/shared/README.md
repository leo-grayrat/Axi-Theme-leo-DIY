# Import Script Notes

Chinese version: [README_cn.md](./README_cn.md)

These scripts are intentionally conservative.

Current defaults:

- `dry-run` is enabled unless `--write` is passed.
- existing targets are skipped unless `--overwrite` is passed.
- reports are always written to `imports/reports/`.
- manual review queues are written to `imports/review/`.

Implemented first-pass behavior:

- `github-notes`: scans markdown files and maps them to `Notes` by default.
- `local-md`: scans local markdown files and maps them to `Notes` by default.
- `bangumi-blogs`: accepts JSON or HTML and maps entries to `Blog/bangumi`.
- `bangumi-reviews`: accepts JSON or HTML and maps entries to `Moments/review`.
- `qzone-samples`: turns captured QQ Zone browser samples into standardized JSON plus a validation
  report.
- `qzone`: imports standardized QQ Zone JSON into `Moments/status`, while long items are redirected
  into the manual review queue.

Still intentionally deferred for later rounds:

- image downloading and localization
- richer Bangumi page scraping
- full BBCode compatibility
- QQ Zone rich media conversion

## QQ Zone-specific notes

QQ Zone is intentionally treated as a sample-driven source.

Current assumptions:

- the user captures real samples in their own logged-in browser session
- sample files are stored under `imports/raw/qzone/requests`, `screenshots`, and `notes`
- the normalization step emits one standard JSON shape before final import

Expected normalized fields:

- `id`
- `publishDate`
- `content`
- `images`
- `sourceUrl`
- `rawType`
- `rawCapturedAt`
- `rawRef`

Supported `rawType` values:

- `api-json`
- `har-entry`
- `html-fragment`

Accuracy is not claimed until real samples have been normalized and manually verified against the
captured screenshots or visible page content.
