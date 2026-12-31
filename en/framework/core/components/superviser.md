---
description: Monitor in-process collectors, detect inactivity and cancel registrations by key.
icon: eye
---

# Superviser

`Superviser<T>` monitors in-process collectors using activity reports and consecutive error counts. Applications can look up and remove collectors by key, observe registration events and decide when to reconnect devices.

## The Meaning of Registration and Keys

Source: [framework/Zongsoft.Core/test/unit/Components/SuperviserTest.cs](https://github.com/Zongsoft/framework/blob/20399236a9f54aaf4db9e67559dfae175bd8a176/Zongsoft.Core/test/unit/Components/SuperviserTest.cs#L21-L29) (excerpt).

{% code title="SuperviserTest.cs" %}
```csharp
private void Initialize(int count = 2)
{
	for(int i = 0; i < count; i++)
	{
		var name = $"S{i + 1}";
		_superviser.Supervise(name, new MySupervisable(name));
		_superviser.Supervise(name, new MySupervisable(name));
	}
}
```
{% endcode %}

The example uses `Superviser<string>` to monitor a test collector called `MySupervisable`. Registering the same key twice creates one registration and increments `Count` once.

## Cancel Monitoring and Object Notification

Source: [framework/Zongsoft.Core/test/unit/Components/SuperviserTest.cs](https://github.com/Zongsoft/framework/blob/20399236a9f54aaf4db9e67559dfae175bd8a176/Zongsoft.Core/test/unit/Components/SuperviserTest.cs#L47-L66) (excerpt).

{% code title="SuperviserTest.cs" %}
```csharp
public void TestUnsupervise()
{
	this.Initialize(2);

	Assert.True(_superviser.Unsupervise("S1", out var observable));
	Assert.NotNull(observable);
	Assert.IsType<MySupervisable>(observable);
	Assert.Equal("S1", ((MySupervisable)observable).Name);
	Assert.True(((MySupervisable)observable).IsUnsupervised(TimeSpan.FromSeconds(10)));
	Assert.False(_superviser.Contains("S1"));

	Assert.True(_superviser.Unsupervise("S2", out observable));
	Assert.NotNull(observable);
	Assert.IsType<MySupervisable>(observable);
	Assert.Equal("S2", ((MySupervisable)observable).Name);
	Assert.True(((MySupervisable)observable).IsUnsupervised(TimeSpan.FromSeconds(10)));
	Assert.False(_superviser.Contains("S2"));

	Assert.Equal(0, _superviser.Count);
}
```
{% endcode %}

When `Unsupervise` succeeds, its `out` parameter returns the original object. This removes the registration. The application still owns the collector and is responsible for disposing of it.

## Concurrent Behavior

The following contract applies to the unreleased development version of Zongsoft.Core.

`Supervise` returns a shared `ISupervision<T>` handle. The first instance registered for a key wins. Use `ReferenceEquals(handle.Observable, collector)` to check the instance. If another collector owns the key, leave the handle alone. Any holder can dispose of it to cancel the registration. Once it expires, `Observable` returns null. An old handle cannot cancel a replacement.

You can supervise an already running collector. A shared handle may be available during initialization. The `Supervised` event indicates a successful subscription. Failed initialization rolls back the registration without paired events. Key equality and hashing must be stable, fast, free of side effects and must never call back into the supervisor.

`Supervisable<T>` accepts one observer at a time. The same observer can reuse its active subscription. Overlapping or reentrant initialization throws `System.InvalidOperationException`. Subclasses can override `OnSubscribed` and `OnUnsupervised`. Capture the current `Observer` when starting asynchronous work so a late operation cannot report to a replacement. Data and errors received before activation are not replayed.

- `Observer?.OnNext(value)` reports activity or a heartbeat and resets the consecutive error count. A polling collector should report activity after a successful read. Raising a separate data event alone does not renew the deadline.
- `Observer?.OnError(error)` reports an error and refreshes activity. The supervisor calls `OnError` with the consecutive count for that report. Returning `true` ends this registration.
- `Observer?.OnCompleted()` ends the subscription immediately. Disposing of the subscription sends no completion notification.

Reports go directly to the observer. Concurrent and reentrant callbacks may overlap. Completion and cancellation do not wait for reports in progress. Return promptly and let the application coordinate shutdown, reconnection and reuse. A registered wrapper that needs per-source settings and cancellation callbacks must implement `ISupervisable<T>` and relay those details.

## Lifecycle and Applicable Boundaries

The source’s `Options` take precedence over supervisor defaults. Each subscription takes its `Lifecycle` at startup. The default is 60 seconds. Zero disables inactivity checks. Negative values are invalid. The default scan interval is one second. Queries, enumeration and duplicate registration do not renew activity. A late report cannot revive an expired registration. The default `ErrorLimit` of -1 allows unlimited errors. Zero ends supervision on the first error. Keep options stable during each registration.

Supervision ends on manual removal or clearing (`Manual`), failure (`Failed`), inactivity (`Inactived`) or explicit completion (`Completed`). The supervisor releases the subscription, notifies the source, then raises `Unsupervised`. Cancellation during `Supervised` removes the key immediately and defers cleanup until the notification returns. If the subscription arrives after cancellation, the registering caller releases it.

Event and cancellation callback failures go to diagnostics and leave the registration or cancellation in effect. For a single cancellation, subscription disposal errors reach the caller after notifications. Bulk, scan and deferred cleanup log failures and continue.

The supervisor manages in-process registrations. Applications own the collectors and decide when to reconnect or register again. A disposed supervisor rejects new registrations and event handlers. See [Service ownership](../services/locating.md) and [Notifications](../common/notification.md).

## Run the Collector Sample

Use the .NET 11 SDK and follow the [sample instructions](https://github.com/Zongsoft/framework/blob/20399236a9f54aaf4db9e67559dfae175bd8a176/Zongsoft.Core/samples/superviser/README.md) to start the interactive terminal. Each collector reports data every two seconds. If data reports keep the registration active, allow more than one sampling interval for the inactivity timeout to accommodate scheduling delays.

1. Enter `create R --lifecycle:10s --errors:0 --reconnect`, then `open R` to start sampling.
2. Enter `pause R`, then `heartbeat R` before the deadline. The heartbeat refreshes the deadline and resets the consecutive error count. Run `info R` to see that sampling is still paused and the last sample time is unchanged.
3. Enter `error R` to trigger `Failed`. After two seconds the sample reopens the same instance and registers it again. Inactivity (`Inactived`) triggers the same sequence.
4. Enter `remove R` to cancel supervision for this collector alone. During the delay, this command cancels the pending reconnect. Closing the collector with `close R`, running `reset` or exiting also cancels the corresponding reconnects.

The sample provides automatic reconnection as an opt-in feature. Applications can use the reason supplied by `Unsupervised` to decide what to do next.
