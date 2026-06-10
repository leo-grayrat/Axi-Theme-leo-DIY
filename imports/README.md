# Import Workspace

This directory is reserved for migration tooling inputs and reports.

Recommended local-only structure:

```text
imports/
  raw/
    github-notes/
    bangumi-blogs/
    bangumi-reviews/
    local-md/
    qzone/
  reports/
  review/
  state/
  tmp/
```

These subdirectories are ignored by Git so personal exports, temporary reports, and imported text do
not get committed by accident.

Available commands:

```bash
npm run import:github-notes -- --input imports/raw/github-notes
npm run import:bangumi-blogs -- --input imports/raw/bangumi-blogs
npm run import:bangumi-reviews -- --input imports/raw/bangumi-reviews
npm run import:local-md -- --input imports/raw/local-md
npm run import:qzone -- --input imports/raw/qzone
```

Behavior:

- All import commands default to `--dry-run`.
- Use `--write` to actually generate content files.
- Use `--overwrite` to rebuild existing generated targets.
- Reports are written to `imports/reports/`.
- Manual review queues are written to `imports/review/`.

Suggested input formats:

- `github-notes` / `local-md`: a directory of `.md` / `.mdx` files.
- `bangumi-blogs`: JSON export or saved HTML detail pages.
- `bangumi-reviews`: JSON export or saved collection HTML pages.
- `qzone`: structured JSON export preferred, HTML export accepted as fallback.
