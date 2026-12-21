---
description: "Make the complete release directory into a Linux installation package, check the entry, systemd and installation lifecycle."
icon: box
---

# Packaging Tool

`dotnet-pack` makes the prepared application directory as `.tar.gz`, `.deb` or `.rpm`, and generates the metadata and lifecycle script required for installation. It will not compile business plugins or automatically complete the runtime directory for you.

## Select Format

| Commands | product | Applicable delivery methods |
| --- | --- | --- |
| `tar` | tar.gz and installation script | Explicitly run the install/uninstall process |
| `deb` | Debian packages | Target system package manager |
| `rpm` | RPM package | Target system package manager |

The tool uses .NET writing format, and the packaging phase does not rely on external packaging commands; verification and installation should still be performed in a suitable target environment. When Windows generates Linux packages, it also checks for inference of executable permissions.

## Make a Package

The historical Web host script below shows how the host selected files for delivery. It depends on variables and installation hooks defined elsewhere in that script. Do not run it unchanged with current versions.

Source: [hosting/web/default/pack.cmd](https://github.com/Zongsoft/hosting/blob/064f7cb4c05e3d0b7182b350655126e5e658b8f9/web/default/pack.cmd#L77-L101) (excerpt from earlier revision 064f7cb4).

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

The excerpt uses the legacy `--daemon-bind` option and `$(name)` syntax. Current versions expand `${name}` and read listener declarations from application configuration. Use `--daemon-environments` to write selected environment variables to the service file.

## File and Installation Path

Omit positional entries to include the source tree. Select files and directories with paths, wildcards or `source:target` aliases. `--exclude` matches from the source root and supports `*`, `?` and recursive `**` patterns.

Root path aliases such as `/etc/nginx/conf.d/zongsoft.web.conf` represent installation to the system path. deb/rpm handles it as the corresponding root path entry, tars it into `.root/` and copies it by the installation script. Update, retention, and deletion policies for application files and machine configurations should be confirmed separately.

## Systemd Entry

Packager includes an existing `.service` file or generates a unit from the startup command. To omit the service, pass `--daemon:none` explicitly.

Starting with Packager 3.0.0, `--daemon` only selects the service. The application name determines the package name and default installation path. Review both when upgrading scripts and use `--install-path` to retain the previous location if needed. For the Web host, use `Zongsoft.Hosting.Web.dll` as the entry assembly. The service name can be `zongsoft.web`.

## Deliver a service package to Containerizer

This example requires Packager and Containerizer 3.0.0 or later. It assumes that `publish` contains a framework-dependent .NET console application named `Shop.dll` and its runtime configuration. Run these commands from the parent directory of `publish`.

{% code title="PackageShop.sh" %}
```sh
dotnet-pack tar --source:publish --output:../linux --name:shop --version:1.0.0 --daemon:Shop --platform:linux --architecture:x64 --runtime:dotnet "--daemon-command:dotnet ./Shop.dll"
tar -tf linux/shop@1.0.0-x64.tar.gz
dotnet-containerize plan linux/shop@1.0.0-x64.tar.gz --name:shop --version:1.0.0 --output:plans
```
{% endcode %}

Check for `Shop.service`, `.application` and `.bindings` at the installation root. Use `--daemon-directory` to set the working directory of a generated service. In an existing unit, `ExecStart` must begin with an absolute path or a program name without slashes.

`.application` records the main service, working directory, startup arguments and runtime requirements. Rebuild older packages that lack this file. Set `runtime=dotnet` under `[shop]` in the draft. Web applications can select `runtime=aspnet`. The package's `--runtime` constrains the manifest selection and `--libraries` declares native library requirements. Standalone native programs can omit `runtime`.

For container delivery, omit `--migration` when packaging and declare each migration separately with `migration#N`. Use `dependencies` for startup dependencies. Relative targets of read-only `file!` mounts resolve against the installation root. Mounts cannot replace startup files.

## Lifecycle and Verification

Extension scripts are supported before and after installation and before and after uninstallation. The current generator distinguishes between Debian upgrade actions and remaining RPM instances to avoid mistaking upgrades for final uninstalls; scripts carried by older versions of installed packages may still affect upgrades, so supported legacy paths need to be tested.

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

The above selects execution according to the actual generated format and replaces the file name; they check the product and do not perform installation. Focus on checking the entry files, installation paths, dependencies, permissions, configuration tags and service scripts, and then verify the first installation, upgrade and final uninstallation in the disposable target environment.

{% hint style="warning" %}
🚨 The script in the installation package will modify system services and paths. Just because the package can be read does not mean that installation, upgrade, and uninstallation are all secure; do not directly use production applications to verify generation rules.
{% endhint %}

Source references: [packager](https://github.com/Zongsoft/tools/tree/main/packager), [Full options](https://github.com/Zongsoft/tools/blob/main/packager/README.zh-Hans.md).
