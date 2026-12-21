---
description: 沿 hosting 已有方案部署 Discussions 领域与 Web 插件。
icon: rocket
---

# 部署第一个插件

使用公开 hosting 的 Web 宿主与 Discussions 包。示例以 hosting 提交 4f68307f 和 .NET 11 为准。准备自己的隔离数据库、身份和文件存储配置。只使用已发布的包时，无需检出 framework 或 discussions。希望先离线演练时可[使用 Codex 技能](codex.md)。

## 1. 确认现有方案已经包含业务插件

来源：[hosting/web/web.deploy](https://github.com/Zongsoft/hosting/blob/4f68307f4f1a6a88f6c43f33c8e8e370588260f2/web/web.deploy#L33-L35)（4f68307f 节选）。

{% code title="web.deploy" %}
```ini
[plugins zongsoft discussions]
nuget:Zongsoft.Discussions@0.13.0
nuget:Zongsoft.Discussions.Web@0.13.0
```
{% endcode %}

0.13.0 是该提交的方案锁定的包版本，不表示 NuGet 上永远最新。领域库和 Web 库要一起部署；数据、安全和其他公共插件由同一方案的其余条目提供。

## 2. 区分宿主发布与业务构建

在 hosting/web/default 目录执行。显式关闭本地程序集引用，从 NuGet 还原宿主依赖。入口为 Zongsoft.Hosting.Web.dll。

{% code title="发布真实 Web 宿主" %}
```powershell
dotnet publish Zongsoft.Hosting.Web.csproj -c Release -f net11.0 -p:ZongsoftFrameworkPathReferenced=false -o ./out
```
{% endcode %}

该命令只准备宿主运行文件。本地构建的 discussions 不会自动替代部署清单中的 NuGet 0.13.0；本地源码构建步骤见[业务插件](first-business-plugin.md)。

## 3. 为隔离环境准备配置

先审阅站点 .env、web/.env、.deploy/default 下选定的环境与网络文件，以及 .deploy/.shared 的模板。只使用隔离测试配置。根据[首次查询](../framework/data/quickstart.md)核对映射、驱动和数据库脚本。

使用 Deployer 8.1.0 先预览部署。报告会写入当前目录，解析包可能访问包源。

{% code title="从 hosting/web/default 收集插件" %}
```powershell
dotnet deploy .deploy --source:. --output:./out --dry-run --report:plan.json --host:web --site:default --scheme:default --environment:development --network:internal --debug:off --edition:Release --framework:net11.0 --platform:win --architecture:x64
```
{% endcode %}

按目标选择平台、架构和网络。核对计划、包源和输出后，在隔离目录移除 `--dry-run` 重新执行，再检查实际文件。部署器不创建数据库。

## 4. 核对本地修改是否进入运行目录

使用 NuGet 清单时运行的是包内版本。调试本地修改，应停止宿主后，把 discussions 构建的 DLL/PDB 以及相应 plugin、option、mapping 更新到 out/plugins/zongsoft/discussions，并保留 Web 模板目录。不能把旧包和新源码混在一起后依然按同一版本排障。

领域与 Web 的资源清单见[部署文件格式](../references/deploy-files.md)。部署后应同时看到两个插件清单、领域映射、选项和用户列表模板。

## 5. 从运行目录启动并验证

{% code title="启动 Web 宿主" %}
```powershell
Set-Location ./out
dotnet ./Zongsoft.Hosting.Web.dll
```
{% endcode %}

监听地址由宿主配置提供。先确认 /Application，再用 [forum.http](https://github.com/Zongsoft/discussions/blob/main/docs/http/forum.http) 的只读查询验证论坛接口。401/403、404、连接失败和空结果代表不同问题，按[运行与调试](run-and-debug.md)逐层排查。

这条路径会连接配置中的业务依赖。文档迁移阶段的离线编译和回归检查不能替代你所在环境的完整部署验收。
