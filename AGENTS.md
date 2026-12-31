# Zongsoft 文档协作规则

- `zh/` 与 `en/` 是同一 GitBook 站点的两个语言空间。先读对应目录的 [中文规则](zh/AGENTS.md) 和 [English rules](en/AGENTS.md)。站点的默认语言是简体中文。
- 技术变更同时更新两种语言。仅修正单语措辞时保留另一种语言原文。保持页面相对路径、分组标识、顺序、层级、图标与示例一致，语言选择由 GitBook 提供。
- 根目录放项目说明、许可证、[术语表](terminology.json)和自动化工具。语言空间各自维护 `README.md`、`SUMMARY.md` 与 `.gitbook/assets/`。避免跨空间相对链接。保留 GitBook 已分配的结构标识。
- 逐字摘录链接到 GitHub 提交及真实行号，在 [摘录清单](scripts/excerpts.json) 登记。标明历史版本。教学示例说明依赖与调用条件。变更 API 时核对语义、异常和清理路径。
- 日常运行 `npm run validate` 检查导航、站内链接、双语内容和摘录清单。改动源码摘录时，按 [README](README.md) 另行核对固定提交。按影响范围人工检查译文、示例、图示标签和站点预览。
- 文本使用 UTF-8，按 `.gitattributes` 检出换行。代码使用 Tab，YAML 和导航缩进使用空格。

## 协作范围

- 日常开发、验证和提交以本仓库为范围。仅在明确要求跨仓库同步时才检查或修改 `skills` 或源码仓库。分别报告无法同步的内容和原因，不因其他仓库缺失、工作树未清理或检查失败而阻塞本仓库提交。
- 示例使用虚构数据和配置，注明开源来源并遵守许可。检查正文、文件名、链接、元数据及生成物，确保不含凭据、个人路径或内部标识，且能脱离私有依赖运行。
- 只读任务仅报告差异。保留已有改动，未经明确授权不提交、推送或发布。

## English

Apply [the English rules](en/AGENTS.md) and [the Chinese rules](zh/AGENTS.md) within their respective directories. Update both languages in one change for technical revisions. Keep paths, navigation structure, icons and executable examples aligned. Preserve existing GitBook structure keys. Place assets inside each language directory and keep the glossary and verification tools at the root.

Pin verbatim excerpts to a commit and line range in both pages and the shared manifest. Identify historical versions. Run `npm run validate` locally. When excerpts change, compare them with the pinned commits using the [documented checks](README.md). Review translations, runnable examples, diagrams and site previews as applicable.

Only inspect or change other checkouts when cross-repository synchronization is explicitly requested. Report unavailable checks separately. Other checkouts and their status do not block local documentation work or commits.

Use fictional data and configuration. Respect licenses and attribution. Check filenames, links, metadata, text and generated artifacts for secrets, personal paths and internal identifiers. Examples must run without private dependencies. Keep read-only reviews free of edits, preserve existing work and obtain explicit authorization before committing, pushing or publishing.
