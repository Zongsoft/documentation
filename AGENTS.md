# Zongsoft 文档协作规则

- `zh/` 与 `en/` 是同一 GitBook 站点的两个语言空间。先读对应目录的 [中文规则](zh/AGENTS.md) 和 [English rules](en/AGENTS.md)。站点的默认语言是简体中文。
- 技术变更同时更新两种语言。仅修正单语措辞时保留另一种语言原文。保持页面相对路径、分组标识、顺序、层级、图标与示例一致，语言选择由 GitBook 提供。
- 根目录放项目说明、许可证、[术语表](terminology.json)和自动化工具。语言空间各自维护 `README.md`、`SUMMARY.md` 与 `.gitbook/assets/`。避免跨空间相对链接。保留 GitBook 已分配的结构标识。
- 逐字摘录链接到 GitHub 提交及真实行号，在 [摘录清单](scripts/excerpts.json) 登记。标明历史版本。教学示例说明依赖与调用条件。变更 API 时核对语义、异常和清理路径。
- 提交前运行 [README](README.md) 中的检查。人工核对翻译、实际可运行性、图示标签和站点预览。
- 文本使用 UTF-8，按 `.gitattributes` 检出换行。代码使用 Tab，YAML 和导航缩进使用空格。

## English

Apply [the English rules](en/AGENTS.md) and [the Chinese rules](zh/AGENTS.md) within their respective directories. Update both languages in one change for technical revisions. Keep paths, navigation structure, icons and executable examples aligned. Preserve existing GitBook structure keys. Place assets inside each language directory and keep the glossary and verification tools at the root.

Pin verbatim excerpts to a commit and line range in both pages and the shared manifest. Identify historical versions. Run the [documented checks](README.md) and review translation quality, behavior, diagram labels and published navigation manually.
