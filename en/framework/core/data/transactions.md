---
description: "Responsibilities and main types of Zongsoft.Data.Transaction class and Zongsoft.Data.Transactions namespace."
icon: rotate
---

# Zongsoft.Data.Transaction

`Zongsoft.Data.Transaction` provides lightweight ambient transaction objects in the core class library. Transaction status, transaction information, transaction stages and transaction participation registration types are located in the `Zongsoft.Data.Transactions` namespace. It is used to express a commit or rollback application layer transaction in a data service, batch or cross-component operation.

## Main Responsibilities

* Maintain the ambient transaction in the current asynchronous context via `Transaction.Current`.
* Supports the creation of transactions with common isolation levels using factory methods such as `ReadCommitted()`, `RepeatableRead()`, and `Serializable()`.
* End a transaction explicitly with `CommitAsync` or `RollbackAsync`. Leaving an `await using` scope rolls back a transaction that has no decision yet.
* Support transaction participant registration and stage notification through `IEnlistment`, `EnlistmentContext` and `EnlistmentPhase`.
* Provides a unified transaction abstraction for data services, batch processing, and cross-component operations.

## Typical Usage

This page describes the Core 8.8.0 transaction contract. When using candidates, check that the package source contains the matching versions. See [Transactions and Consistency](../../data/transactions.md) for a Discussions example involving a topic, its content and statistics.

Implement `Zongsoft.Data.Transactions.IEnlistment` and register the participant with `transaction.Context.Enlist(participant)` before the decision starts. The root calls `OnEnlistAsync` in registration order. Each participant reports its actual result in an `EnlistmentResult`.

## Checking a write

Await `CommitAsync` or `RollbackAsync` to obtain a `TransactionCompletion`. If explicit completion throws, check `transaction.Context.Completion` after the transaction finishes. A request rejected before acceptance can leave the transaction active. Check `IsRoot` first. Completing a child scope does not confirm a database commit.

| Root `Status` | Meaning and action |
| --- | --- |
| `Committed` | Commit confirmed. Cleanup or `Completed` callback failures leave the commit condition true. Check `Failures` and avoid repeating the write. |
| `Aborted` | Rollback confirmed. Check `RequestedPhase`, `EffectivePhase` and the rollback cause in `Exception`. |
| `Undetermined` | The final result is uncertain. Look up the stored record by operation ID. |
| `Partial` | Some participants confirmed commit and others confirmed rollback. Inspect `Enlistments` before compensating affected resources. |

Finish all child scopes before committing the root. A child rollback makes an undecided root rollback-only. Use `RollbackAsync(error)` to preserve a business exception. Handle the original exception according to your application policy after a successful rollback. If rollback also fails, the propagated exception already includes the business cause. Implicit rollback failures are logged to preserve the exception that caused scope exit.

## Related Resources

* [Zongsoft.Data](README.md)
* [Data Engine](../../data/README.md)
* [Transaction source code](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Data/Transaction.cs)
* [Transactions source code directory](https://github.com/Zongsoft/framework/tree/main/Zongsoft.Core/src/Data/Transactions)

## Asynchronous Completion and Environment Scope

This excerpt shows how the cited Discussions revision uses `await using` and `CommitAsync`. It depends on the module’s posting service, content handling and statistics methods.

In the Discussions 1.1.0 candidate, `ThreadService.OnInsertAsync` opens a transaction and calls `SetContentAsync` to prepare the content. When the insert affects zero rows, returning from the `await using` scope triggers rollback. Otherwise the service links the first post and updates statistics before awaiting `CommitAsync`. The historical excerpt below illustrates the transaction scope and commit order.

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
