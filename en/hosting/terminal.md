---
description: "Use an interactive terminal to verify plugins, commands, and backend services, and distinguish between running identities and deployment plans."
icon: terminal
---

# Terminal Host

The terminal host is suitable for observing plugin loading, calling business commands and reproducing background tasks. It preserves command interaction, so it is easier to see input, output, and error context than directly installing the business as a system service.

## Start the Portal

The terminal entry point awaits host creation, execution, and cleanup in order.

Import `System.Threading.Tasks` and `Microsoft.Extensions.Hosting` for this `Main` method. See [Application.cs](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Plugins/src/Hosting/Application.cs) for the API.

{% code title="Program.cs" %}
```csharp
static async Task Main(string[] args)
{
	var host = await Zongsoft.Plugins.Hosting.Application.TerminalAsync(
		"zongsoft.terminal", [.. args, "host=terminal", "site=daemon"]);

	await host.RunAsync();
}
```
{% endcode %}

`host=terminal` identifies the interactive host, and `site=daemon` enables it to combine the configuration and plugins of the background scene. Do not change both to the same value for the sake of "unification of names", existing deployment manifests will use them to select different resources.

## Start with a Minimal App

If there is no business deployment plan yet, complete [Deploy Your First Plugin](../get-started/deploy-first-plugin.md) first. This tutorial is based on Discussions and existing hosts, and is suitable for learning the relationship between Main, Terminal and command plugins.

When using an existing terminal from the hosting repository, follow the root directory instructions to prepare the framework output before checking `terminal/.deploy`, scenario manifest, and `deploy.cmd`. The script combines host compilation, plugin deployment and solution selection. `dotnet build` cannot be regarded as the entire deployment work.

The deployed directory can be launched through the corresponding executable file or DLL; execute from the run directory:

{% code title="RunTerminal.ps1" %}
```powershell
dotnet ./Zongsoft.Hosting.Terminal.dll
```
{% endcode %}

## Verify Command

In the terminal, first execute `help` to view the actual command tree, `plugin.list` to view the deployed plugins, and then execute the business command. When the command does not exist, first check the builtin path, command plugin and dependencies; when the command exists but the call fails, then check the service resolution and business configuration.

[The first business plugin](../get-started/first-business-plugin.md) is mounted and deployed from the Discussions module, data service and plugin; for the actual implementation of the site message command, see [command model](../framework/core/components/commands.md). The existence of the command class does not mean that it has been mounted to the current terminal. Please refer to the actual plugin tree.

## Shutdown and signals

The default terminal host translates Ctrl+C or SIGINT into an `Aborting` notification. A handled interrupt keeps the host running. An unhandled interrupt requests shutdown. Ctrl+Break, SIGQUIT, and SIGTERM request shutdown directly. Interrupt handlers must return promptly without waiting for their own host to stop. A custom host lifetime manages its own signals.

Standard input lives for the lifetime of the process. Shutdown ends the input wait without closing standard input or waiting for the underlying console read. The host still waits for interactive commands to clean up and workers to stop. The entry point can exit once `RunAsync` returns.

## Debugging and Exiting

When attaching the debugger, the running DLL, PDB, and source code versions should match; after modifying the source code, it only rebuilds but does not copy the output, and breakpoints may still correspond to the old implementation. Stop the host before manually replacing files, and keep the target directory and deployment version records.

To exit, use `exit -yes`. If it stops slowly, check whether the [worker](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) is still waiting for external requests, message processing, or unresponsive cancellation. Do not change all background tasks to force exit first.

The auto-upgrade test must match the release with the actual application name `zongsoft.terminal` and check that `.deployer` is still in the deployment directory. See [upgrade integration](../framework/upgrading/workflow.md) for details.

Source references: [terminal project](https://github.com/Zongsoft/hosting/tree/main/terminal).
