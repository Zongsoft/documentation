---
description: "在业务仓库中使用 Zongsoft 技能，按项目依赖验证插件、数据和部署。"
icon: terminal
---

# 使用 Codex 技能

Codex 插件把技能、示例和校验脚本安装到开发环境。应用的 [业务插件](first-business-plugin.md) 由宿主加载，两类插件各自有独立的版本和安装位置。团队只需业务仓库、项目要求的 .NET SDK、已发布的 NuGet 包和相应 .NET Tools。

## 从团队提供的市场安装

团队从源码制作市场时，先在仓库根目录运行 `npm ci --ignore-scripts`，再运行 `npm run build`，使用 `artifacts/build` 中的完整市场。构建会从 GitHub 获取固定版本的 XSD 并核验哈希。从市场目录或 Git 分支安装后，可直接用插件内的 XSD 离线校验清单和数据映射。遇到 `schema-mismatch` 时，检查清单与映射是否分别使用了 `zongsoft` 与 `zongsoft-data` 随附的 XSD。即使仅检查 XML 结构，也必须匹配根元素和命名空间。

本地预览请保留团队提供的完整市场目录，包括隐藏文件。以下命令假定该目录为当前目录下的 zongsoft-skills，内含 .agents/plugins/marketplace.json 和 plugins。先用 `codex plugin --help` 确认当前 CLI 支持插件命令。

{% code title="InstallSkills.ps1" %}
```powershell
codex plugin marketplace add ./zongsoft-skills
codex plugin add zongsoft@zongsoft-agent-skills
codex plugin add zongsoft-hosting@zongsoft-agent-skills
codex plugin list --marketplace zongsoft-agent-skills
```
{% endcode %}

按需安装 `zongsoft-data`、`zongsoft-tools`、`zongsoft-guidelines`，使用相同的市场后缀。新开对话，指明业务项目和验收目标。团队采用 Git 市场后可运行 `codex plugin marketplace upgrade zongsoft-agent-skills`，再核对安装版本。固定标签的团队需显式选择新标签。

## 给出可验证的任务

- **业务插件**。请按项目实际引用的包创建最小插件，检查 [清单](../framework/plugins/plugin-file.md) 与 [选项](../references/option-files.md)，分别验证发现、配置和首次调用。
- **数据**。请核对 [映射](../framework/data/mapping.md) 主键成员和 [数据模式](../framework/data/schema.md) 投影，保留租户条件。没有测试数据库时只验证映射和投影。
- **宿主**。请用 [部署工具](../tools/deployer.md) 在临时目录分别渲染两个站点，确认配置互不覆盖，按 [部署宿主](../hosting/deployment.md) 检查结果。
- **工具**。请在临时目录预演 [部署文件](../references/deploy-files.md) 的复制计划，核对目标路径和遗漏的程序集，保留已有部署。
- **代码规范**。请按当前分析器版本解释 ZS 诊断，只修正本次变更并重新构建。

{% hint style="warning" %}
安装技能不会升级业务包，也不代表允许对真实主机执行部署、升迁、安装或容器操作。示例版本与业务项目不同时，先核对项目锁文件和工具帮助。
{% endhint %}
