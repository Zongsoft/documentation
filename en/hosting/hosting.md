---
description: "Choose a terminal, backend, or web host, and understand application identity, configuration directories, and plugin lifecycle."
icon: server
---

# Host Overview

The host provides process entry, configuration, service container, logs and start-stop lifecycle, and the plugin provides business capabilities. Keeping the host entry simple allows the same business component to be reused in different deployment solutions; the prerequisite for reuse is that the target host has the interaction or protocol capabilities it needs.

## Choose a Host

| Type | main entrance | Suitable for the scene | read |
| --- | --- | --- | --- |
| Terminal | Interactive commands | Development and debugging, manual diagnostics, and reproduction of background behavior | [Terminal Host](terminal.md) |
| Daemon | long term [worker](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) | Consume messages, execute jobs, and system services | [Background Service Host](daemon.md) |
| Web | HTTP pipeline | Controller, interface, gateway | [Web Host](web.md) |

The terminal can simulate background business, but the web controller and middleware still require a web host; plugins that use terminal input should not be started unconditionally in non-interactive services.

## How the Current Source Code Is Built

Hosting targets `net11.0` with `ZongsoftFrameworkPathReferenced` enabled by default. When framework is checked out alongside it, build the shared libraries for the same target and configuration first. For NuGet, pass `-p:ZongsoftFrameworkPathReferenced=false` to both restore and build.

For the Core 8.8.0 transaction contract, the host supplies Core 8.8.0, Web 8.3.0, Plugins 8.2.0 and Plugins.Web 8.2.0. When deploying Data 8.3.0 and its matching drivers, check plugin directories for duplicate shared assemblies. See [Prerequisites](../get-started/prerequisites.md).

## Running Directory and Identity

Taking the actual deployment list of hosting/web/default as an example, Main.plugin is placed in plugins, and other configurations are selected by variables such as scheme, site, environment, etc.; see [Deploy Your First Plugin](../get-started/deploy-first-plugin.md) for the deployment location of Discussions.

Source: [hosting/web/default/.deploy](https://github.com/Zongsoft/hosting/blob/064f7cb4c05e3d0b7182b350655126e5e658b8f9/web/default/.deploy#L7-L10) (excerpt from earlier revision 064f7cb4).

{% code title=".deploy" %}
```ini
#@import ../web.deploy

[plugins]
nuget:Zongsoft.Plugins/plugins/Main.plugin
```
{% endcode %}

The published entry point is Zongsoft.Hosting.Web.dll, and its dependency list and runtime configuration are generated with dotnet publish. Plugins and.option files are completed by the deployment manifest, and the deployment cannot be deemed complete simply by the existence of the assembly file.

The executable file name, runtime application name, `host` and `site` are not necessarily the same. The application name affects configuration and upgrade matching, and `host/site` participates in deployment and running configuration selection. The current application name of the terminal is `zongsoft.terminal`, but the entry assembly is `Zongsoft.Hosting.Terminal`.

The working directory, application directory and content root path should also be understood separately, see [basic concepts](../overview/concepts.md#host). When starting a service from a different directory, incorrect relative paths can cause configuration, database, or plugin resources to resolve to different locations.

## Verification of a Complete Boot

First confirm that the process is started correctly, then check plugin loading, builtin and service registration, and finally verify the business call. Some providers delay establishing a connection until first access, exposing endpoint, permissions, or DLL version errors.

When stopping, the host notifies the [worker](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) to stop and release the resources it owns. Business workers should stop receiving new tasks, pass cancellations, and wait for necessary in-flight operations; they should not rely on force exit to replace normal lifecycle design.

Next step: [Deploy a Host](deployment.md), [Container Environments](containerization.md), [Plugin hosting integration](../framework/plugins/hosting.md).

Source references: [hosting repository](https://github.com/Zongsoft/hosting).
