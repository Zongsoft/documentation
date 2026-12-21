---
description: 将完整发布目录制作为 Linux 安装包，检查入口、systemd 和安装生命周期。
icon: box
---

# 打包工具 dotnet-pack

`dotnet-pack` 将已经准备好的应用目录制作为 `.tar.gz`、`.deb` 或 `.rpm`，并生成安装所需的元数据与生命周期脚本。它不会替你编译业务插件或自动补齐运行目录。

## 选择格式

| 命令 | 产物 | 适用交付方式 |
| --- | --- | --- |
| `tar` | tar.gz 及安装脚本 | 显式运行安装/卸载流程 |
| `deb` | Debian 包 | 目标系统包管理器 |
| `rpm` | RPM 包 | 目标系统包管理器 |

工具使用 .NET 写入格式，打包期不依赖外部打包命令；验证及安装仍应在适合的目标环境进行。Windows 生成 Linux 包时，还需检查可执行权限的推断结果。

## 制作一个包

下方是 Web 宿主历史脚本的节选，展示如何选择交付文件。它依赖脚本前文设置的变量和安装钩子。请勿直接用于当前版本。

来源：[hosting/web/default/pack.cmd](https://github.com/Zongsoft/hosting/blob/064f7cb4c05e3d0b7182b350655126e5e658b8f9/web/default/pack.cmd#L77-L101)（历史版本 064f7cb4 节选）。

{% code title="pack.cmd" %}
```bat
dotnet-pack %format%              ^
	--name:Zongsoft.Hosting.Web   ^
	--title:Zongsoft.Web          ^
	--edition:%edition%           ^
	--version:%version%           ^
	--compilation:%compilation%   ^
	--framework:%framework%       ^
	--platform:%platform%         ^
	--architecture:%architecture% ^
	--Environment:%environment%   ^
	--ASPNETCORE_ENVIRONMENT:%environment% ^
	--daemon:zongsoft.web         ^
	--daemon-bind:8069            ^
	--daemon-environments:Environment,ASPNETCORE_ENVIRONMENT ^
	--postinstalled:"../../.deploy/%scheme%/nginx/reload-nginx.sh" ^
	--postuninstalled:"../../.deploy/%scheme%/nginx/reload-nginx.sh" ^
	--exclude:**/logs/;bin/$(compilation)/$(framework)/*.staticwebassets.* ^
	../../mime                    ^
	appsettings.json              ^
	web*.config                   ^
	web*.option                   ^
	wwwroot                       ^
	plugins                       ^
	bin/$(compilation)/$(framework):~ ^
	"../../.deploy/%scheme%/nginx/zongsoft.web.conf:/etc/nginx/conf.d/zongsoft.web.conf"
```
{% endcode %}

历史脚本里的 `--daemon-bind` 和 `$(name)` 属于旧版语法。当前版本使用 `${name}` 展开变量，在应用配置中声明监听地址。`--daemon-environments` 可将选定的环境变量写入服务文件。

## 文件和安装路径

省略打包项时收集源目录。可用文件、目录、通配符和 `source:target` 别名选择内容。`--exclude` 相对于源目录匹配，支持 `*`、`?` 和跨目录的 `**`。

根路径别名如 `/etc/nginx/conf.d/zongsoft.web.conf` 表示安装到系统路径。deb/rpm 将它作为对应根路径项处理，tar 放到 `.root/` 并由安装脚本复制。应用文件与机器配置的更新、保留和删除策略应分别确认。

## systemd 入口

未禁用服务时，Packager 会收录已有的 `.service`，或根据启动命令生成服务。若不需要服务，请显式传入 `--daemon:none`。

从 Packager 3.0.0 起，`--daemon` 只选择服务，应用名称决定包名和默认安装路径。升级旧脚本时请核对这两项，必要时用 `--install-path` 保留原目录。使用 Web 宿主时，入口程序集为 `Zongsoft.Hosting.Web.dll`，服务名可以是 `zongsoft.web`。

## 向 Containerizer 交付服务包

以下示例适用于 Packager 和 Containerizer 3.0.0 及以上版本。假设 `publish` 中已有框架依赖的 .NET 控制台应用 `Shop.dll` 及其运行配置。在包含 `publish` 的目录执行以下命令。

{% code title="PackageShop.sh" %}
```sh
dotnet-pack tar --source:publish --output:../linux --name:shop --version:1.0.0 --daemon:Shop --platform:linux --architecture:x64 --runtime:dotnet "--daemon-command:dotnet ./Shop.dll"
tar -tf linux/shop@1.0.0-x64.tar.gz
dotnet-containerize plan linux/shop@1.0.0-x64.tar.gz --name:shop --version:1.0.0 --output:plans
```
{% endcode %}

检查安装根的 `Shop.service`、`.application` 和 `.bindings`。生成服务时可用 `--daemon-directory` 指定包内工作目录。已有服务的 `ExecStart` 须以绝对路径或不含斜杠的程序名开头。

`.application` 记录主服务、工作目录、启动参数和运行要求。旧包缺少该文件时需要重新制包。在草稿的 `[shop]` 中补填 `runtime=dotnet`，Web 应用可选 `runtime=aspnet`。包内的 `--runtime` 约束清单选择，`--libraries` 声明所需的原生库。独立原生程序可以省略 `runtime`。

容器化交付时，请用 `migration#N` 单独声明升迁，制包时省略 `--migration`。用 `dependencies` 声明启动依赖。用 `file!` 挂载只读配置时，相对目标从安装根解析，不能覆盖启动入口。

## 生命周期与验证

安装前后、卸载前后支持扩展脚本。当前生成器区分 Debian 升级动作及 RPM 剩余实例，避免把升级误当最终卸载；旧版已安装包携带的脚本仍可能影响升级，所以还需测试受支持的旧版路径。

{% code title="InspectPackages.sh" %}
```bash
tar -tf application.tar.gz
dpkg-deb --info application.deb
dpkg-deb --contents application.deb
rpm -qip application.rpm
rpm -qlp application.rpm
rpm -qp --scripts application.rpm
```
{% endcode %}

以上按实际生成格式选择执行，替换文件名；它们检查产物，不执行安装。重点核对入口文件、安装路径、依赖、权限、配置标记及服务脚本，再在可丢弃目标环境验证首次安装、升级和最终卸载。

{% hint style="warning" %}
🚨 安装包中的脚本会修改系统服务与路径。包能被读取不代表安装、升级和卸载都安全；不要直接用生产应用验证生成规则。
{% endhint %}

源码入口：[打包器](https://github.com/Zongsoft/tools/tree/main/packager)、[完整选项](https://github.com/Zongsoft/tools/blob/main/packager/README.zh-Hans.md)。
