---
description: "Zongsoft.Components Worker worker model and worker command."
icon: person-running
---

# Worker

[`Worker`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) is a runtime component model in Zongsoft that can be started, stopped, paused and resumed. It is suitable for expressing objects with lifecycle such as background services, event exchangers, scheduling servers, message listeners, device collectors, etc.

[Workers](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) unify lifecycle commands and running status. host, terminal commands, or plugin startup processes can control different runtime components with the same set of methods.

## Key Types

| Type | Description |
| --- | --- |
| [`IWorker`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) | Defines `StartAsync`, `StopAsync`, `PauseAsync`, and `ResumeAsync`. |
| [`WorkerBase`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/WorkerBase.cs) | Provides thread-safe state transitions, an enablement check at startup, state change events, and asynchronous disposal. |
| [`WorkerState`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/WorkerState.cs) | [Worker](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) status enumeration, including stopped, running, paused, etc. |
| [`WorkerCommandBase`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/Commands/WorkerCommandBase.cs) | [Worker](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) command base class, used to expose worker lifecycle operations as commands. |
| [`WorkerStartCommand`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/Commands/WorkerStartCommand.cs)、[`WorkerStopCommand`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/Commands/WorkerStopCommand.cs) | Start and stop [workers](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs). |
| [`WorkerPauseCommand`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/Commands/WorkerPauseCommand.cs)、[`WorkerResumeCommand`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/Commands/WorkerResumeCommand.cs) | Suspend and resume [workers](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs). |
| [`WorkerInfoCommand`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/Commands/WorkerInfoCommand.cs) | View [worker](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) status and basic information. |

## Lifecycle

{% stepper %}
{% step %}
## StartAsync

[`WorkerBase.StartAsync(...)`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/WorkerBase.cs) checks the enabled status and current status, enters `Starting`, then calls the startup logic of the derived class, and enters `Running` after success.
{% endstep %}

{% step %}
## PauseAsync / ResumeAsync

`CanPauseAndContinue` indicates whether the worker supports pausing and resuming. Unsupported operations throw `System.NotSupportedException`. Pausing preserves resources and progress. Resuming continues with the same resources. A stop and restart cycle loses that continuity.
{% endstep %}

{% step %}
## StopAsync

The stop process enters `Stopping`, releases running resources, such as closing the event channel, stopping the scheduling server, unsubscribing or releasing external connections, and finally returns to `Stopped`.
{% endstep %}
{% endstepper %}

## Concurrency, failures, and disposal

`Enabled` controls startup only. Changing it during a run affects the next start. The worker keeps running, and pause, resume, stop, and disposal remain available.

Concurrent calls to the same operation share its result. Stop waits for the active operation. Start, pause, and resume return immediately if a different operation is in progress. For example, `StartAsync` during shutdown does not queue a restart. Await `StopAsync` before starting again.

If startup fails, `OnStopAsync` cleans up partially initialized resources. A cleanup failure leaves the worker in `Stopping`. Retry stop or disposal explicitly. If pause or resume fails, the derived class must undo partial work while the base class restores the previous state. Notification errors leave committed state changes intact. Canceling a stop request ends only that caller's wait. Cleanup continues.

`WorkerBase` implements only `System.IAsyncDisposable`. Use `await using` or await `DisposeAsync`. Release all owned resources in `OnStopAsync`, including when startup never ran or completed only partially. You can restart after a successful stop. Once disposal begins, normal lifecycle methods are permanently disabled. Concurrent disposal calls share the current attempt. Retry `DisposeAsync` after cleanup fails. Successful cleanup sets `IsDisposed` and runs only once. Diagnostic properties and `ToString` remain available.

Lifecycle callbacks and state change handlers must never await lifecycle operations or disposal of their own worker. The owner should coordinate subsequent actions outside the callback to prevent circular waits.

Worker commands await the corresponding asynchronous methods. `--timeout` limits the command's wait while the operation continues. `start --force` skips only the command's `Enabled` check. `WorkerBase` still checks `Enabled` at startup.

## Hangfire Example

`Server` in `Zongsoft.Externals.Hangfire` inherits from [`WorkerBase`](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/WorkerBase.cs), creates `BackgroundJobServer` when started, and releases the server instance when stopped. It also exposes the `Handlers` collection, allowing plugins to mount the scheduling handler to `/Workbench/Scheduler/Handlers`.

Source: [framework/externals/hangfire/src/Zongsoft.Externals.Hangfire-daemon.plugin](https://github.com/Zongsoft/framework/blob/a6432f2d69ac3d80f625eaf0405b19eaa07e1cfa/externals/hangfire/src/Zongsoft.Externals.Hangfire-daemon.plugin#L19-L31) (excerpt).

{% code title="Zongsoft.Externals.Hangfire-daemon.plugin" %}
```xml
	<extension path="/Workspace/Externals/Hangfire">
		<object name="Server" type="Zongsoft.Externals.Hangfire.Server, Zongsoft.Externals.Hangfire">
			<expose name="Handlers" value="{path:../@Handlers}" />
		</object>
	</extension>

	<extension path="/Workbench/Scheduler">
		<object name="Handlers" value="{path:/Workspace/Externals/Hangfire/Server/Handlers}" />
	</extension>

	<extension path="/Workbench/Startup">
		<object name="Hangfire" value="{path:/Workspace/Externals/Hangfire/Server}" />
	</extension>
```
{% endcode %}

This design allows the server itself to only care about lifecycle, while the handler and startup method are combined by the plugin manifest. The command system can also expose operations such as `start`, `stop`, `pause`, `resume` to the terminal or management program.

[Workers](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/IWorker.cs) are suitable for components with a clear lifecycle that may be started and stopped uniformly by the host. One-time tasks, common business services, or objects without persistent state generally do not need to implement `IWorker`. Suspension and resumption capabilities are governed by `CanPauseAndContinue`; workers that do not support suspension should not forcefully expose suspension semantics.

## Reference Implementation

* [WorkerBase.cs](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Components/WorkerBase.cs)
* [Components/Commands Worker Commands](https://github.com/Zongsoft/framework/tree/main/Zongsoft.Core/src/Components/Commands)
* [Hangfire Server.cs](https://github.com/Zongsoft/framework/blob/main/externals/hangfire/src/Server.cs)
