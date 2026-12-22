---
description: Zongsoft.Data.Transaction 类与 Zongsoft.Data.Transactions 命名空间的职责和主要类型。
icon: rotate
---

# Zongsoft.Data.Transaction

`Zongsoft.Data.Transaction` 提供[核心类库](https://github.com/Zongsoft/framework/tree/main/Zongsoft.Core)中的轻量环境事务对象，事务状态、数据库会话登记和终结结果类型位于 `Zongsoft.Data.Transactions` 命名空间。它用于在数据服务、批处理或跨组件操作中表达一段可提交或回滚的应用层事务。

## 主要职责

* 通过 `Transaction.Current` 维护当前异步上下文中的环境事务。
* 支持以 `ReadCommitted()`、`RepeatableRead()`、`Serializable()` 等工厂方法创建常用隔离级别的事务。
* 通过 `CommitAsync` 或 `RollbackAsync` 显式终结事务。`await using` 在退出时对未终结的范围发起回滚。
* 通过 `IEnlistment` 登记唯一的数据库会话，向根事务报告实际结果。
* 为数据服务、批处理和跨组件操作提供统一事务抽象。

## 典型用法

下文说明 Core 8.9.0 的事务契约。Discussions 创建主题时如何处理主记录、正文和统计，见[事务与一致性](../../data/transactions.md)。

使用 `await using` 创建 `Zongsoft.Data.Transaction`。同一异步调用链中的子范围共享根事务的隔离级别和数据库会话。一个根事务最多登记一个会话，不能跨数据源。

- 显式等待返回 `Task` 的 `CommitAsync` 或 `RollbackAsync`。先结束子范围、释放查询枚举器并归还共享租约。存在未结束的子范围或根会话仍在使用时，显式终结抛出 `InvalidOperationException`，可以释放资源后重试。
- 提交只在接受决议前检查取消。接受后立即恢复调用方的父事务环境，拒绝时保留当前范围。重复相同决议不会再次操作数据库。不要并发终结同一范围。
- 子范围提交只结束本范围。子范围回滚或未提交即处置会将根事务标记为 `IsRollbackOnly`。此时请求根提交会执行回滚并报告失败。已捕获的业务异常本身不会改变事务状态。
- 未显式终结的范围在处置时使后代失效并回滚。需要确认回滚结果时请显式等待 `RollbackAsync`。传入原始异常时，回滚失败会同时保留两项故障。

## 如何判断写入结果

通过根事务的 `Context.Status` 区分 `Active`、`Committed`、`Aborted` 和 `Undetermined`。`IsCompletionRequested` 表示已接受决议，`IsCompleted` 表示终结及通知已完成，`IsEnlisted` 表示曾登记数据库会话。

任一活动范围都可登记根事务通知。确认提交时按登记顺序等待 `OnCommitted`，确认回滚时按相反顺序等待 `OnRollbacked`，随后按登记顺序等待 `OnCompleted(status => ...)`。结果未知时只执行最后一类。通知使用返回 `ValueTask` 的委托，在原事务之外运行，可访问数据库、开启新事务和派发事件。通知或清理失败单独记录，不改变已确认的结果。

## 相关资源

* [Zongsoft.Data](README.md)
* [数据引擎](../../data/README.md)
* [Transaction 源码](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Core/src/Data/Transaction.cs)
* [Transactions 源码目录](https://github.com/Zongsoft/framework/tree/main/Zongsoft.Core/src/Data/Transactions)

## 异步完成与环境作用域

以下摘录展示指定版本的 Discussions 如何使用 `await using` 和 `CommitAsync`。示例依赖模块提供的发帖服务、正文处理和统计更新方法。

在 Discussions 1.2.0中，`ThreadService.OnInsertAsync` 显式创建事务，随后调用 `SetContentAsync` 准备正文。插入零行时直接返回，由 `await using` 触发回滚。成功时完成正文帖关联和统计更新，再等待 `CommitAsync`。下方历史摘录仅展示事务范围和提交顺序。

来源：[src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L354-L369)（历史版本 9d61ac85 节选）。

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

提交请求只在被接受前检查取消。请求被接受后，提交或回滚、资源清理和完成通知会继续执行。取消不能证明数据库已回滚。

`DisposeAsync` 会先退出当前环境事务作用域，再异步回滚未完成事务，防止旧作用域影响后续代码。它不会自动将任意 HTTP 请求、消息确认或外部系统操作纳入原子事务。

数据引擎中的连接、隔离和跨系统边界见[事务与一致性](../../data/transactions.md)。
