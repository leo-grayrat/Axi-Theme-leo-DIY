# 导入脚本说明

这些脚本刻意保持保守。

当前默认行为：

- 除非显式传入 `--write`，否则默认开启 `dry-run`
- 如果目标文件已存在，除非传入 `--overwrite`，否则默认跳过
- 报告始终写入 `imports/reports/`
- 人工审核队列始终写入 `imports/review/`

当前首轮已实现的行为：

- `github-notes`：扫描 Markdown 文件，默认映射到 `Notes`
- `local-md`：扫描本地 Markdown 文件，默认映射到 `Notes`
- `bangumi-blogs`：接受 JSON 或 HTML，并映射到 `Blog/bangumi`
- `bangumi-reviews`：接受 JSON 或 HTML，并映射到 `Moments/review`
- `qzone-samples`：把抓到的 QQ 空间浏览器样本标准化成统一 JSON，并生成验证报告
- `qzone`：把标准化后的 QQ 空间 JSON 导入到 `Moments/status`，较长条目会被送入人工审核队列

仍然故意留到后续轮次再做的内容：

- 图片下载和本地化
- 更完整的 Bangumi 页面抓取
- 更完整的 BBCode 兼容
- QQ 空间富媒体转换

## QQ 空间专项说明

QQ 空间这一路被明确视为“样本驱动”的来源。

当前假设：

- 用户会在自己已登录的浏览器会话中抓取真实样本
- 样本文件会放在 `imports/raw/qzone/requests`、`screenshots` 和 `notes`
- 标准化步骤会先产出一份统一 JSON，再进入最终导入

标准化后预期字段：

- `id`
- `publishDate`
- `content`
- `images`
- `sourceUrl`
- `rawType`
- `rawCapturedAt`
- `rawRef`

支持的 `rawType`：

- `api-json`
- `har-entry`
- `html-fragment`

在真实样本被标准化、并且已经人工对照截图或页面可见内容完成核验之前，不应宣称 QQ 空间导入“已经准确”。
