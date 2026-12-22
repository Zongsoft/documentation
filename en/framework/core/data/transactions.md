---
description: "Responsibilities and main types of Zongsoft.Data.Transaction class and Zongsoft.Data.Transactions namespace."
icon: rotate
---

# Zongsoft.Data.Transaction

`Zongsoft.Data.Transaction` provides lightweight ambient transaction objects in the core class library. Transaction status, session registration and completion result types are located in the `Zongsoft.Data.Transactions` namespace. It is used to express a commit or rollback application layer transaction in a data service, batch or cross-component operation.

## Main Responsibilities

* Maintain the ambient transaction in the current asynchronous context via `Transaction.Current`.
* Supports the creation of transactions with common isolation levels using factory methods such as `ReadCommitted()`, `RepeatableRead()`, and `Serializable()`.
* End a transaction explicitly with `CommitAsync` or `RollbackAsync`. Leaving an `await using` scope rolls back a transaction that has no decision yet.
* Enlist one database session through `IEnlistment` and report its actual outcome to the root.
* Provides a unified transaction abstraction for data services, batch processing, and cross-component operations.

## Typical Usage

This page describes the transaction contract in Core 8.9.0. See [Transactions and Consistency](../../data/transactions.md) for a Discussions example involving a topic, its content and statistics.

Use `await using` with `Zongsoft.Data.Transaction`. Nested scopes share the root isolation level and database session. A root can enlist at most one session and cannot span data sources.

- Await `CommitAsync` or `RollbackAsync`. Both return `Task`. Finish child scopes, dispose enumerators and return shared leases first. An open child blocks its parent and an active session blocks its root. An explicit attempt throws `InvalidOperationException` and can be retried after release.
- Commit checks cancellation before accepting the decision. Acceptance immediately restores the parent in the calling flow. Rejection keeps the current scope. Repeating a decision does not repeat the database operation. Avoid concurrent completion requests.
- A child commit ends its own scope. Rolling back or disposing an unfinished child sets `IsRollbackOnly` on the root. A subsequent root commit rolls back and reports failure. A caught business exception alone does not change the outcome.
- Disposal invalidates descendants and rolls back an unfinished scope. Await an explicit rollback to observe failure. If a cause is supplied, a failed rollback preserves both errors.

## Checking write outcomes

Read the root's `Context.Status` for `Active`, `Committed`, `Aborted` or `Undetermined`. `IsCompletionRequested` means a decision was accepted, `IsCompleted` includes notification completion and `IsEnlisted` records whether a database session joined.

Any active scope can register root callbacks returning `ValueTask`. Confirmed commits run `OnCommitted` in registration order. Confirmed rollbacks run `OnRollbacked` in reverse order. Then `OnCompleted(status => ...)` runs in registration order, including when the outcome is unknown. Notifications run outside the original transaction and can access data, start a transaction or raise events. Cleanup and callback errors are logged separately and leave confirmed outcomes intact.

## Related Resources

* [Zongsoft.Data](README.md)
* [Data Engine](../../data/README.md)
* [Transaction source code](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Data/Transaction.cs)
* [Transactions source code directory](https://github.com/Zongsoft/framework/tree/main/Zongsoft.Core/src/Data/Transactions)

## Asynchronous Completion and Environment Scope

This excerpt shows how the cited Discussions revision uses `await using` and `CommitAsync`. It depends on the module’s posting service, content handling and statistics methods.

In Discussions 1.2.0, `ThreadService.OnInsertAsync` opens a transaction and calls `SetContentAsync` to prepare the content. When the insert affects zero rows, returning from the `await using` scope triggers rollback. Otherwise the service links the first post and updates statistics before awaiting `CommitAsync`. The historical excerpt below illustrates the transaction scope and commit order.

Source: [src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L354-L369) (excerpt from earlier revision 9d61ac85).

{% code title="ThreadService.cs" %}
```csharp
await using(var transaction = new Transaction())
{
	//调用基类同名方法，插入主题数据
	var count = await base.OnInsertAsync(data, schema, options, cancellation);

	if(count < 1)
		return count;

	//更新发帖人关联的主题统计信息
	await this.SetMostRecentThreadAsync(data, cancellation: cancellation);

	//提交事务
	await transaction.CommitAsync(cancellation);

	return count;
}
```
{% endcode %}

Cancellation is checked before the commit request is accepted. Once accepted, completion continues through commit or rollback, cleanup and notification. Cancellation alone cannot confirm a rollback.

`DisposeAsync` will first exit the current ambient transaction scope, and then asynchronously roll back the unfinished transaction to prevent the old scope from affecting subsequent code. It does not automatically include arbitrary HTTP requests, message acknowledgments, or external system operations into atomic transactions.

See [Transactions and Consistency](../../data/transactions.md) for connections, isolation, and cross-system boundaries in the data engine.
