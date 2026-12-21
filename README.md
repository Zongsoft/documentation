# Zongsoft Documentation

Zongsoft 开发框架、宿主和工具链的双语文档。中英文共用一个仓库和一条主分支，在 GitBook 中分别维护两个语言空间。

| Language | Read online | Edit | Navigation |
| --- | --- | --- | --- |
| 简体中文 | [中文文档](https://docs.zongsoft.com/) | [zh/](zh/README.md) | [目录](zh/SUMMARY.md) |
| English | [English documentation](https://docs.zongsoft.com/documentation/en/) | [en/](en/README.md) | [Contents](en/SUMMARY.md) |

[GitBook 站点映射](gitbook-docs.yaml)把两个现有空间连接到 `main` 分支。保留 `section-1`、`space-1`、`space-2` 三个标识。专题首页使用目录下的 `README.md`。技术更新应通过同一个拉取请求提交两个语言版本。

## 贡献文档

1. 在同一分支编辑 `zh/` 和 `en/` 下相同路径的页面。新增、移动或删除页面时，同步维护两份 `SUMMARY.md`。
2. 参照[术语表](terminology.json)和[协作规则](AGENTS.md)。图片放在对应语言的 `.gitbook/assets/` 下。GitBook 按空间处理相对链接。
3. 在仓库根目录用 Node.js 24 或更高版本运行以下命令。`npm test` 从相邻的 `framework`、`discussions`、`hosting` 仓库读取 Git 对象，不读取开发中的文件。没有这些仓库时，依次运行 `npm run validate` 和 `npm run examples -- --fetch`。

```sh
npm ci --ignore-scripts
npm test
```

## Contributing

Edit matching paths under `zh/` and `en/` together. Keep each language's navigation and assets inside its directory. Review the [glossary](terminology.json) and [editing rules](AGENTS.md) before opening a pull request.

Install dependencies with `npm ci --ignore-scripts` on Node.js 24 or later. Run `npm run validate` to check navigation, frontmatter, local links, GitBook blocks, shared API names and code parity. Run `npm run examples -- --fetch` to compare excerpts with pinned GitHub commits. If you already have all three source repositories next to this checkout, `npm test` runs both checks locally.

For source excerpts, update the links in both languages and the commit, path and line range in [scripts/excerpts.json](scripts/excerpts.json). The checks compare source text and leave compilation, runtime behavior and translation quality to reviewers.

[MIT License](LICENSE)
