---
description: 从发表主题与更新统计理解事务边界、提交和外部副作用。
icon: book-open
---

# 事务与一致性


Discussions 1.1.0 在 `ThreadService.OnInsertAsync` 中插入主题，关联正文帖并更新统计。下面的历史摘录仅用于说明业务边界。使用 Core 8.9.0 时，采用 `await using` 并等待 `CommitAsync` 或 `RollbackAsync`。

来源：[src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L200-L234)（历史版本 9d61ac85 节选）。

{% code title="ThreadService.cs" %}
```csharp
protected override int OnInsert(IDataDictionary<Models.Thread> data, ISchema schema, DataInsertOptions options)
{
	if(!data.TryGetValue(p => p.Post, out var post) || post == null || string.IsNullOrEmpty(post.Content))
		throw new InvalidOperationException("Missing content of the thread.");

	//确保数据模式含有“主题内容贴”复合属性
	schema.Include("Post{*}");

	//更新主题内容贴的相关属性
	post.Visible = false;
	post.Approved = this.ServiceProvider.ResolveRequired<ForumService>().CanPublish(data);
	data.SetValue(p => p.Approved, post.Approved);
	schema.Include(nameof(Models.Thread.Approved));

	var content = DataDictionary.GetDictionary<Post>(post);
	return Utility.MutateContent(content, () => this.Posting.GetContentFilePath(content), () =>
	{
		using(var transaction = new Transaction())
		{
			//调用基类同名方法，插入主题数据
			var count = base.OnInsert(data, schema, options);

			if(count < 1)
				return count;

			//更新发帖人关联的主题统计信息
			this.SetMostRecentThread(data);

			//提交事务
			transaction.Commit();

			return count;
		}
	});
}
```
{% endcode %}

## 为什么在这里建立事务

方法先确认主题正文存在，并把 Post 导航包含进数据模式。随后插入主题与正文关系，再更新所属论坛和作者的统计，最后提交。插入没有成功时直接返回，不会执行 Commit。

服务通过环境事务协调资源。会话登记、嵌套范围与最终状态见[核心事务](../core/data/transactions.md)。

## 统计也属于业务状态

SetMostRecentThread 更新论坛的最后发帖信息、作者累计主题数和最近主题信息。只复制 Insert 而漏掉这些步骤，会出现主题存在但列表摘要和个人统计不一致的情况。

## 事务覆盖范围

以下行为适用于 Data 8.4.0 与 Core 8.9.0 的配套版本。数据库会话归属于根事务。清空或复制 `TransactionContext.Parameters` 不会重置会话或将其转给另一个事务。

环境事务的所有操作使用同一可写数据源。即使首先执行查询，也选择 `Write` 或 `All`，随后复用该会话。找不到可写来源或下一次访问需要另一数据源时，在执行前失败。

在环境事务中，`Paginated` 回调和 `await foreach` 循环都能使用同一会话执行下一条命令。引擎按需缓冲剩余结果并释放物理读取器，原查询可以继续枚举和执行从属查询。缓冲没有容量上限，大结果集请分页。

请先结束枚举，再显式提交或回滚根事务，否则会抛出 `InvalidOperationException`。缓冲失败会阻止新命令执行，根事务无法提交。即使数据源禁用了物理事务，这条规则也适用于逻辑提交。

数据源声明 `ITransactionFeature.Suppressed` 时，环境事务允许查询、存在性判断、聚合和只读命名命令。会话参与逻辑终结及通知。增删改、可写命名命令和普通导入会抛出 `NotSupportedException`。显式设置 `DataImportOptions.TransactionSuppressed` 的独立导入不占用根会话，外层回滚不能撤销导入。需要独立执行其他操作时，可用 `TransactionContext.SuppressAsync` 暂时隔离环境事务。

`DataSession.Completion` 通过 `EnlistmentResult.Status` 与 `Exception` 给出终结状态和故障。业务代码检查[根事务状态](../core/data/transactions.md)。提前处置会话可能导致根提交失败。提交结果未知时先核实持久化结果，清理和通知故障由框架单独报告。

Discussions 1.2.0由业务服务控制提交顺序。发布主题时，`ThreadService` 先准备正文并插入主题，再关联正文帖、更新统计，最后提交。发布普通回帖时由 `PostService` 更新统计。无论正文是否内嵌，发布都在一个事务范围内完成。

帖子更新、反馈写入和消息写入通过 `SaveContentAsync` 处理。只有外置正文需要额外的事务范围。Discussions 1.2.0 要求存储提供程序支持 `FileMode.CreateNew`，遇到同名文件时拒绝写入并保留已有文件。并发写入同一路径时，存储提供程序须保证独占新建。在嵌套范围内写文件失败会使根事务只能回滚。写完文件并关闭后，服务登记回滚清理。若此时根事务已开始终结，服务清理新文件并停止写入。否则，待数据操作及后置回调成功且影响行数为正后再提交。

发送消息时，`MessageService.SendAsync` 将消息及收件人记录写入同一 MySQL 数据库。收件人写入抛错或返回零行时不提交消息。子范围完成后仍以根事务结果为准。根事务确认回滚后，服务尝试删除新文件。若结果为 `Undetermined`，保留文件并先核对数据库中的正文路径。

## 核实提交结果不明的操作

如果应用需要在提交响应丢失后确认结果，可以在同一数据库事务中写入业务数据和成功回执。用业务范围、目标记录、操作者和操作号唯一定位回执，保存请求的原始条件和实际结果。其他操作可能已更新目标记录，当前版本无法证明哪次请求成功。

若根事务返回 `Undetermined`，先退出原事务，再用独立的限时令牌，在权威数据库的新会话中只读查询回执。条件一致且结果自洽时，返回原结果。同号异参时报告冲突。查无回执、查询超时或记录损坏时，保留未决状态，避免自动重发。回执只证明同一数据库事务内的写入。外部文件仍须单独核实。

## 验证这条路径

使用隔离站点与临时数据库，检查发表后的主题、正文、论坛摘要和作者统计。模拟插入、统计或 `Executed` 回调失败，再单独测试外层回滚。核对原记录、新文件与根事务状态，并检查授权失败时没有写入。
