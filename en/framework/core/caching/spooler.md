---
description: "Understand batch buffering, trigger conditions, concurrent refresh and data consumption from the framework log implementation and existing tests."
icon: layer-group
---

# Spooler

Spooler temporarily stores continuously arriving entries and then hands them over to the batch callback for processing. The framework's file logger uses this to reduce the overhead of writing files item by item. It is an in-process buffer. When the entries have not been handed over to the persistence system, the process may still be lost due to exit.

## Actual Usage Location: File Log

Source: [framework/Zongsoft.Core/src/Diagnostics/FileLogger.cs](https://github.com/Zongsoft/framework/blob/a6432f2d69ac3d80f625eaf0405b19eaa07e1cfa/Zongsoft.Core/src/Diagnostics/FileLogger.cs#L59-L67) (excerpt).

{% code title="FileLogger.cs" %}
```csharp
protected FileLogger(TimeSpan period, int capacity, string filePath, int fileLimit = FILE_LIMIT)
{
	this.FilePath = filePath?.Trim();
	this.FileLimit = Math.Max(fileLimit, 0);
	this.Logging = period > TimeSpan.Zero || capacity > 1 ? new(this.OnFlushAsync, period, capacity) : null;

	if(this.Logging != null)
		this.Logging.Failed += this.OnFailed;
}
```
{% endcode %}

The constructor determines whether to enable logging buffering based on period and capacity. The actual writing and file size management is implemented by the logger's OnFlushAsync; the Spooler itself only organizes the staging and delivery of entries. For log business examples, see [diagnostics log](../diagnostics/README.md).

## From Put to Explicit Refresh

Discussions does not use Spooler directly, so the framework is used for testing below. Flusher is a test receiver in the same file that consumes received entries and accumulates the count; TestContext provides the test cancellation token.

Source: [framework/Zongsoft.Core/test/unit/Caching/SpoolerTest.cs](https://github.com/Zongsoft/framework/blob/a6432f2d69ac3d80f625eaf0405b19eaa07e1cfa/Zongsoft.Core/test/unit/Caching/SpoolerTest.cs#L30-L55) (excerpt).

{% code title="SpoolerTest.cs" %}
```csharp
public async Task TestFlushAsync()
{
	const int COUNT = 1000;

	var flusher = new Flusher<string>();
	await using var spooler = new Spooler<string>(flusher.OnFlushAsync, TimeSpan.FromHours(1));
	Assert.True(spooler.IsEmpty);
	Assert.Equal(0, flusher.Count);

	await spooler.FlushAsync(TestContext.Current.CancellationToken);
	Assert.True(spooler.IsEmpty);
	Assert.Equal(0, flusher.Count);

	#if NET8_0_OR_GREATER
	await Parallel.ForAsync(0, COUNT, TestContext.Current.CancellationToken, async (index, cancellation) => await spooler.PutAsync($"Value#{index}", cancellation));
	#else
	for(int i = 0; i < COUNT; i++)
		await spooler.PutAsync($"Value#${i}", TestContext.Current.CancellationToken);
	#endif

	Assert.Equal(COUNT, spooler.Count);

	await spooler.FlushAsync(TestContext.Current.CancellationToken);
	Assert.True(spooler.IsEmpty);
	Assert.Equal(COUNT, flusher.Count);
}
```
{% endcode %}

When `PutAsync` completes, the spooler has accepted the item. If the buffer is full, the producer helps flush it to free up space. Acceptance alone does not guarantee a durable write. `FlushAsync` waits for the active callback and flushes one more batch. It does not establish a cutoff for incoming items. The callback must enumerate the sequence to remove items from the buffer and pass the cancellation token to any cancellable operations.

## How to Trigger Capacity and Cycle Respectively?

Source: [framework/Zongsoft.Core/test/unit/Caching/SpoolerTest.cs](https://github.com/Zongsoft/framework/blob/a6432f2d69ac3d80f625eaf0405b19eaa07e1cfa/Zongsoft.Core/test/unit/Caching/SpoolerTest.cs#L58-L77) (excerpt).

{% code title="SpoolerTest.cs" %}
```csharp
public async Task TestLimitAsync()
{
	var flusher = new Flusher<string>();
	await using var spooler = new Spooler<string>(flusher.OnFlushAsync, TimeSpan.FromHours(1), 3);
	Assert.True(spooler.IsEmpty);
	Assert.Equal(0, flusher.Count);

	await spooler.PutAsync("A", TestContext.Current.CancellationToken);
	await spooler.PutAsync("B", TestContext.Current.CancellationToken);
	await spooler.PutAsync("C", TestContext.Current.CancellationToken);
	Assert.Equal(3, spooler.Count);
	Assert.Equal(0, flusher.Count);

	//触发数量限制
	await spooler.PutAsync("D", TestContext.Current.CancellationToken);

	Assert.False(spooler.IsEmpty);
	Assert.Equal(1, spooler.Count);
	Assert.Equal(3, flusher.Count);
}
```
{% endcode %}

This test sets the capacity to 3. The first three items enter the buffer, and when the fourth item is put in, the refresh of the first three items is triggered, and then the fourth item remains in the buffer. Don’t understand capacity as “all orders are placed immediately after item 3 is added”. Unbounded buffering is used when the capacity is zero, and memory growth should be observed in conjunction with consumption speed.

Scheduled, capacity-triggered, and explicit flushes run one at a time. You can change `Period` at runtime. Both constructors accept an optional `System.TimeProvider`. [TestPeriodAsync](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/test/unit/Caching/SpoolerTest.cs) sets the period to one second, advances a test clock, and waits for the callback without sleeping.

## Concurrent Refresh and Callback Responsibilities

Source: [framework/Zongsoft.Core/test/unit/Caching/SpoolerTest.cs](https://github.com/Zongsoft/framework/blob/a6432f2d69ac3d80f625eaf0405b19eaa07e1cfa/Zongsoft.Core/test/unit/Caching/SpoolerTest.cs#L107-L126) (excerpt).

{% code title="SpoolerTest.cs" %}
```csharp
public async Task TestConcurrentFlushAsync()
{
	const int COUNT = 256;
	const int CONCURRENCY = 16;

	var flusher = new RecordingFlusher<int>(TimeSpan.FromMilliseconds(10));
	await using var spooler = new Spooler<int>(flusher.OnFlushAsync, TimeSpan.FromHours(1));

	for(int i = 0; i < COUNT; i++)
		await spooler.PutAsync(i, TestContext.Current.CancellationToken);

	var tasks = Enumerable.Range(0, CONCURRENCY).Select(_ => spooler.FlushAsync(TestContext.Current.CancellationToken).AsTask()).ToArray();
	await Task.WhenAll(tasks);

	Assert.True(spooler.IsEmpty);
	Assert.Equal(1, flusher.Calls);
	Assert.Equal(1, flusher.MaximumConcurrency);
	Assert.Equal(COUNT, flusher.Count);
	Assert.Equal(Enumerable.Range(0, COUNT), flusher.Values.OrderBy(value => value));
}
```
{% endcode %}

RecordingFlusher records the number of concurrencies, the number of calls, and the set of entries in the same test file. The test verifies that multiple FlushAsync requests will not enter the callback concurrently, and this batch of entries will only be consumed once. This does not mean that the external system has exactly-once delivery semantics; timeout retries and idempotent are still the responsibility of the actual receiver.

{% hint style="warning" %}
🚨 Spooler's enumeration will consume the entries in the buffer, and the sequence obtained by the refresh callback will also take out the entries as read. Don't iterate over it for "view current content", and don't count and then write a second time in the same callback. When a batch of data needs to be used multiple times, it should be materialized once in the callback and then operate on this local collection.
{% endhint %}

If a callback throws, items it has already read stay out of the buffer. The caller receives exceptions from direct calls. A periodic failure raises `Failed` and stops the timer. Explicit flushes and writes to a full buffer remain available. `Failed` follows normal event invocation rules, and asynchronous disposal propagates handler exceptions. The spooler provides no logging or automatic retries. For reliable delivery, use persistent messaging or transactions. See [Message reliability](../../messaging/reliability.md).

## Empty, Shut Down and Release

`Clear` discards buffered items without waiting for an active flush. `Spooler` implements only `System.IAsyncDisposable`. Use `await using` or await `DisposeAsync`. Disposal stops intake, requests timer shutdown, and waits for any active flush, timer cleanup, and failure notifications. It leaves buffered items unprocessed and cannot force cancellation of business I/O in an explicit flush. Repeated calls share the result, including periodic failures. To drain the buffer, stop and await producers, flush explicitly, then await disposal. A zero `Count` alone cannot confirm that writes have finished.

Callbacks and failure handlers must never wait for `FlushAsync`, `DisposeAsync`, or a blocked `PutAsync` on the same spooler. The caller must prevent circular waits. The owner should await disposal outside the callback before releasing resources used by the callback.

The `Zongsoft.Caching.Spooler` meter reports accepted items, queue depth, flush duration, waits for capacity, and failures. Configure export through `Zongsoft.Diagnostics`. Use separate acknowledgments to confirm durable writes.

The period should be determined based on the allowed delay, and the limit should be determined based on the time consumption of a single batch and the memory usage. The framework [Spooler.cs](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Caching/Spooler.cs) gives specific boundaries, and the command line interaction use case is in [samples/spooler](https://github.com/Zongsoft/framework/tree/main/Zongsoft.Core/samples/spooler).
