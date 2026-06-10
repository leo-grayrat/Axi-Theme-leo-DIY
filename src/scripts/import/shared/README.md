# Import Script Notes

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
- `qzone`: accepts JSON or HTML and maps entries to `Moments/status`, while long items are
  redirected into the manual review queue.

Still intentionally deferred for later rounds:

- image downloading and localization
- richer Bangumi page scraping
- full BBCode compatibility
- QQ Zone rich media conversion
