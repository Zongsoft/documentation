---
description: Starting and canceling periodic asynchronous callbacks, handling shutdown notifications, and managing resources.
icon: clock
---

# Timer

`Zongsoft.Common.Timer` runs periodic asynchronous callbacks one at a time. Use it for lightweight polling, data collection, and scheduled refreshes within a host. The timer manages cancellation and resources for each run. Your application handles logging and retries. For persistent scheduling across processes, see [Task scheduling](../scheduling.md).

## Create and start a timer

The constructor takes a period, a required callback, and an optional `System.TimeProvider`. Call `Start()` or `Start(state)` to begin scheduling. The first callback runs after one period. Callbacks in the same run never overlap, and missed ticks coalesce into a single notification.

Import `System`, `System.Threading`, and `System.Threading.Tasks` for this method. The caller provides a save callback and a task that signals completion. Once that task completes, asynchronous disposal requests cancellation and waits for the active callback to finish.

{% code title="RunPeriodicTask.cs" %}
```csharp
static async Task RunAsync(Func<CancellationToken, ValueTask> save, Task finished)
{
	await using var timer = new Zongsoft.Common.Timer(
		TimeSpan.FromSeconds(5),
		(_, cancellation) => save(cancellation));

	timer.Start();
	await finished;
}
```
{% endcode %}

`save` must pass its token to any cancellable asynchronous operations. The timer owns the cancellation source for the run. `Start` takes no cancellation token. The argument to `Start(state)` carries application state only.

Change `Period` while the timer is idle or running. Values are clamped to 1–4,294,967,294 milliseconds, preserving fractional milliseconds within that range. Calling `Start` again during a run keeps the original state. Wait for `StopAsync()` to finish before restarting.

## Stop and dispose

| Method | Behavior |
| --- | --- |
| `Stop()` | Requests cancellation of future ticks and the active callback. Returns immediately. |
| `StopAsync()` | Requests cancellation and waits for the callback, cancellation handlers, cleanup, and event handlers to finish. |
| `Dispose()` | Permanently closes the timer and requests cancellation without waiting for cleanup. |
| `DisposeAsync()` | Permanently closes the timer and waits for cleanup and notifications for the same run. |

None of these methods accepts a cancellation token. Cancellation is cooperative. Asynchronous shutdown and disposal wait until the callback exits. To bound your wait, call `WaitAsync` on the task returned by `StopAsync()`. Ending the wait leaves the stop request in effect.

Each restart after shutdown gets a fresh cancellation source. After disposal, you can still read `IsRunning` and `IsDisposed`, but you cannot start the timer or access `Period`. Cleanup runs only once. After calling `Dispose()`, you can await `DisposeAsync()` to wait for cleanup. `IsDisposed` indicates a permanent shutdown request. `IsRunning` stays true until shutdown finishes.

{% hint style="warning" %}
Callbacks, cancellation handlers, event handlers, and any work they depend on must never await asynchronous shutdown or disposal of their own timer. The timer cannot detect this deadlock. Call `Stop()` or `Dispose()` from the callback. The owner should wait outside the callback and keep its dependencies alive until it returns.
{% endhint %}

## Stop and failure notifications

`Stopped` fires once per run after callbacks and resource cleanup finish. The notification itself is part of shutdown. Stopping an idle timer or repeating a stop request raises no additional events. If a failure ends the run, `Failed` fires before `Stopped`. Asynchronous shutdown and disposal wait for the handlers to return.

`Failed` passes a `Zongsoft.Diagnostics.FailureEventArgs` containing the exception and startup state. You decide how to log, alert, or recover. The timer retains run and notification exceptions independently. Editing event arguments cannot change the failure reported by shutdown or disposal. `Failed` invokes each subscriber independently. `Stopped` follows normal event invocation rules, so an exception prevents subsequent handlers from running.

Keep handlers brief. To restart, notify the owner and have a task outside the event call chain await `StopAsync()` before calling `Start`. The timer observes background exceptions internally. Await shutdown or disposal to obtain the result of the run.

## Ownership and references

The timer owns the underlying timer and cancellation source for each run. The caller retains ownership of the state, time provider, and callback. A custom `System.TimeProvider.CreateTimer` must return a valid timer that supports synchronous disposal. See the [full timer contract](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/docs/timers.zh-Hans.md) for limitations when constructing `System.Threading.PeriodicTimer` fails.

See [Timer.cs](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Common/Timer.cs) for the implementation and [TimerTest.cs](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/test/unit/Common/TimerTest.cs) for timing and failure tests.
