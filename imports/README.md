# Import Workspace

Chinese version: [README_cn.md](./README_cn.md)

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
      requests/
      screenshots/
      notes/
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
npm run import:qzone-samples -- --input imports/raw/qzone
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
- `qzone`: capture real samples first, normalize them into standard JSON, then run the final import.

## QQ Zone Runbook

QQ Zone is the only source here that depends on your own logged-in browser session. The intended
workflow is:

1. Capture 5 to 10 real samples from your own QQ Zone history page.
2. Normalize those captures into local standard JSON.
3. Review the generated validation report.
4. Only then run the final `import:qzone` command.

### Step 1: capture real samples in your own browser

Recommended browser: Chromium-based desktop browser. Firefox is acceptable if the same data can be
saved.

1. Open your own QQ Zone timeline and confirm that older posts can still be loaded.
2. Press `F12`, switch to `Network`, enable `Preserve log`, and filter to `Fetch/XHR`.
3. Clear the request list, then scroll the timeline to trigger older entries to load.
4. Find the request whose response visibly contains post text, publish time, and image fields.
5. Save 5 to 10 representative samples covering:
   - text-only status
   - single-image status
   - multi-image status
   - longer status
   - status with emoji or special characters

### Step 2: store the sample files locally

Place your captured materials under `imports/raw/qzone/` using these subdirectories:

- `requests/`: raw API JSON, HAR files, HTML fragments, or saved response bodies
- `screenshots/`: screenshots showing what the page looked like at capture time
- `notes/`: short text notes explaining what each sample is, such as `multi-image` or `long-post`

For each sample, try to keep the base filename aligned across files. Example:

```text
imports/raw/qzone/
  requests/
    2020-05-sample-a.json
    2020-05-sample-b.har
  screenshots/
    2020-05-sample-a.png
    2020-05-sample-b.png
  notes/
    2020-05-sample-a.md
    2020-05-sample-b.md
```

If you must redact sensitive data before handing the sample to the scripts, do not remove:

- post body text
- publish time fields
- image URL fields
- stable record identifiers

### Step 3: normalize and inspect

Run:

```bash
npm run import:qzone-samples -- --input imports/raw/qzone
```

This command is designed to:

- detect whether each sample is `api-json`, `har-entry`, or `html-fragment`
- extract normalized fields into local JSON
- generate a human-readable validation report

Review the generated report before any final import. The report should let you compare:

- sample identifier
- parsed text summary
- parsed publish time
- parsed image count and order
- whether the entry would be sent to manual review

### Step 4: run the final importer

Only after the normalized report looks correct should you run:

```bash
npm run import:qzone -- --input imports/raw/qzone
```

`import:qzone` is expected to read standardized QQ Zone sample data only. It should not be treated
as a reliable "import any saved page" command.
