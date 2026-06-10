# 导入工作区说明

这个目录专门用于存放迁移脚本的输入、报告和中间产物。

推荐仅本地使用的目录结构：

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

这些子目录都已被 Git 忽略，因此你的个人导出数据、临时报告和导入文本不会被误提交。

可用命令：

```bash
npm run import:github-notes -- --input imports/raw/github-notes
npm run import:bangumi-blogs -- --input imports/raw/bangumi-blogs
npm run import:bangumi-reviews -- --input imports/raw/bangumi-reviews
npm run import:local-md -- --input imports/raw/local-md
npm run import:qzone-samples -- --input imports/raw/qzone
npm run import:qzone -- --input imports/raw/qzone
```

行为约定：

- 所有导入命令默认都是 `--dry-run`
- 使用 `--write` 才会真正生成内容文件
- 使用 `--overwrite` 可以重建已存在的生成目标
- 报告会写入 `imports/reports/`
- 人工审核队列会写入 `imports/review/`

建议输入格式：

- `github-notes` / `local-md`：一组 `.md` / `.mdx` 文件
- `bangumi-blogs`：JSON 导出或保存下来的 HTML 详情页
- `bangumi-reviews`：JSON 导出或保存下来的收藏页 HTML
- `qzone`：先抓取真实样本，再标准化成统一 JSON，最后执行正式导入

## QQ 空间操作手册

QQ 空间是这里唯一一个必须依赖你本人已登录浏览器会话的来源。推荐流程是：

1. 从你自己的 QQ 空间历史说说页抓取 5 到 10 条真实样本
2. 把这些样本标准化成本地统一 JSON
3. 查看自动生成的验证报告
4. 只有确认结果可靠后，再运行最终的 `import:qzone`

### 第 1 步：在你自己的浏览器里抓真实样本

推荐浏览器：桌面端 Chromium 系浏览器。Firefox 也可以，只要能拿到同样的数据。

1. 打开你自己的 QQ 空间时间线，并确认还能继续加载更早的说说
2. 按 `F12` 打开开发者工具，切到 `Network`
3. 勾选 `Preserve log`，再把请求过滤到 `Fetch/XHR`
4. 清空请求列表，然后继续下滑页面，让更早的内容被加载出来
5. 找到那个响应里明显包含“说说正文、发布时间、图片字段”的请求
6. 保存 5 到 10 条有代表性的样本，至少覆盖：
   - 纯文字说说
   - 单图说说
   - 多图说说
   - 较长说说
   - 含表情或特殊字符的说说

### 第 2 步：把样本文件放到本地目录

把你抓到的材料放进 `imports/raw/qzone/` 下的这些子目录：

- `requests/`：原始 API JSON、HAR 文件、HTML 片段，或保存下来的响应体
- `screenshots/`：抓取当时页面的截图
- `notes/`：简短说明，比如“这是多图”“这是长说说”

尽量让同一条样本的文件基础名保持一致，例如：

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

如果你在交给脚本前必须先手工打码，请不要删掉这些关键信息：

- 说说正文
- 发布时间字段
- 图片 URL 字段
- 稳定的记录 ID

### 第 3 步：标准化并检查结果

运行：

```bash
npm run import:qzone-samples -- --input imports/raw/qzone
```

这个命令会做几件事：

- 判断每条样本属于 `api-json`、`har-entry` 还是 `html-fragment`
- 抽取统一字段并写成本地 JSON
- 生成一份适合人工核对的可读报告

在正式导入之前，请先查看这份报告。它应该能帮助你对照：

- 样本编号
- 解析出的文本摘要
- 解析出的发布时间
- 解析出的图片数量和顺序
- 该条是否会进入人工审核队列

### 第 4 步：运行正式导入

只有当标准化报告看起来正确时，才继续运行：

```bash
npm run import:qzone -- --input imports/raw/qzone
```

`import:qzone` 预期只读取“已经标准化好的 QQ 空间样本数据”，不要把它当成“随便保存一个网页就能稳定导入”的命令。
