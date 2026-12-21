# Zongsoft 文档协作规则

- `zh/` 与 `en/` 是同一 GitBook 站点的两个语言空间。先读对应目录的 [中文规则](zh/AGENTS.md) 和 [English rules](en/AGENTS.md)。站点的默认语言是简体中文。
- 技术变更同时更新两种语言。仅修正单语措辞时保留另一种语言原文。保持页面相对路径、分组标识、顺序、层级、图标与示例一致，语言选择由 GitBook 提供。
- 根目录放项目说明、许可证、[术语表](terminology.json)和自动化工具。语言空间各自维护 `README.md`、`SUMMARY.md` 与 `.gitbook/assets/`。避免跨空间相对链接。保留 GitBook 已分配的结构标识。
- 逐字摘录链接到 GitHub 提交及真实行号，在 [摘录清单](scripts/excerpts.json) 登记。标明历史版本。教学示例说明依赖与调用条件。变更 API 时核对语义、异常和清理路径。
- 提交前运行 [README](README.md) 中的检查。人工核对翻译、实际可运行性、图示标签和站点预览。
- 文本使用 UTF-8，按 `.gitattributes` 检出换行。代码使用 Tab，YAML 和导航缩进使用空格。

## 主动同步技能与双语文档

- 每次修改技术内容、术语、命令、配置、示例或页面路径时，主动检索两种语言、源码摘录和引用这些内容的技能，无需另行提醒。按公开源码、已发布包和工具版本核实后同步修改。仅修正单语措辞时不改动无关页面。只读任务仅报告差异。
- 从本仓库根目录定位相邻的 `../skills`，确认是 `Zongsoft/skills`，阅读其 `AGENTS.md` 并核对已有改动。按页面路径、类型、命令和配置键查找受影响的技能、模板及评测。修改对应的权威源文件，按该仓库流程同步、生成和验证，避免直接改生成物或安装缓存。
- 技术更新同步 `zh/`、`en/` 的相应内容以及必要的两份 `SUMMARY.md`、术语表和 `scripts/excerpts.json`。逐字摘录仅固定到真实公开提交，区分已发布和开发中行为。按根 README 运行文档及示例检查。
- 可引用任何已确认开源的仓库（含 `Zongsoft/hosting` 和 `Zongsoft/discussions`），遵守其许可与署名要求。
- 仅在需要范例时，才从用户明确授权的闭源项目中按需只读取材。仓库根目录旁的 `../.local/example-sources.json` 仅用于本机定位，缺少清单时优先使用开源示例。允许把用法、代码和文档在本机脱敏后作为公开范例。原始材料、来源清单及其历史不得进入公开仓库、构建输入、日志或发布物。
- 脱敏时统一替换机构名、产品名、命名空间、程序集及包名、服务名、域名、路径和内部链接。使用虚构数据和示例配置，移除凭据、客户信息及可识别业务的细节。检查文件名、注释、图像、元数据、双语正文和生成物，按名称及别名忽略大小写扫描并复核。确认示例脱离私有依赖仍可用，无法确认脱敏完整时不对外分发。
- 保留已有改动，限于本次任务的本地同步。缺少仓库、权限、公开提交或构建入口时继续可完成的部分，并报告待办及原因。交付时说明技能和双语文档的变更或无需修改的依据及验证结果。此规则不授权提交、推送或发布。

### Cross-repository checks

For technical or path changes, update both languages and any affected skill sources, references and tests in the same task. Verify public versions and run the repository checks. Respect open-source licenses and attribution. For explicitly authorized private sources, publish only self-contained examples of usage, code or documentation after local de-identification and review. Replace identifying names and data, remove secrets and private dependencies, and check both languages, filenames, metadata and generated artifacts. Keep originals and the local source list private. Preserve existing edits, report incomplete checks, and keep changes local unless publication is explicitly requested.

## English

Apply [the English rules](en/AGENTS.md) and [the Chinese rules](zh/AGENTS.md) within their respective directories. Update both languages in one change for technical revisions. Keep paths, navigation structure, icons and executable examples aligned. Preserve existing GitBook structure keys. Place assets inside each language directory and keep the glossary and verification tools at the root.

Pin verbatim excerpts to a commit and line range in both pages and the shared manifest. Identify historical versions. Run the [documented checks](README.md) and review translation quality, behavior, diagram labels and published navigation manually.
