---
description: 从发表主题与更新统计理解事务边界、提交和外部副作用。
icon: book-open
---

# 事务与一致性


Discussions 1.1.0 在 `ThreadService.OnInsertAsync` 中插入主题，关联正文帖并更新统计。下面的历史摘录仅用于说明业务边界。使用 Core 8.8.0 时，采用 `await using` 并等待 `CommitAsync` 或 `RollbackAsync`。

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

服务通过环境事务协调资源。参与者登记、嵌套范围与最终状态见[核心事务](../core/data/transactions.md)。

## 统计也属于业务状态

SetMostRecentThread 更新论坛的最后发帖信息、作者累计主题数和最近主题信息。只复制 Insert 而漏掉这些步骤，会出现主题存在但列表摘要和个人统计不一致的情况。

## 事务覆盖范围

Data 8.3.0 的环境会话由根事务终结。可写命名命令在提交前执行并处理后续结果集。流式读取期间，先结束枚举并归还读取器和租约，再等待事务终结。跨连接操作应按各参与者的实际结果判断。

Discussions 1.1.0 候选版由业务服务控制提交顺序。发布主题时，`ThreadService` 先准备正文并插入主题，再关联正文帖、更新统计，最后提交。发布普通回帖时由 `PostService` 更新统计。无论正文是否内嵌，发布都在一个事务范围内完成。

帖子更新、反馈写入和消息写入通过 `SaveContentAsync` 处理。只有外置正文需要额外的事务范围。在嵌套范围内写文件失败会使根事务只能回滚。写完文件并关闭后，服务登记回滚清理。若此时根事务已开始终结，服务清理新文件并停止写入。否则，待数据操作及后置回调成功且影响行数为正后再提交。

发送消息时，`MessageService.SendAsync` 将消息及收件人记录写入同一 MySQL 数据库。收件人写入抛错或返回零行时不提交消息。子范围完成后仍以根事务结果为准。根事务确认回滚后，服务尝试删除新文件。若结果为 `Undetermined` 或 `Partial`，保留文件并先核对数据库中的正文路径。

## 验证这条路径

使用隔离站点与临时数据库，检查发表后的主题、正文、论坛摘要和作者统计。模拟插入、统计或 `Executed` 回调失败，再单独测试外层回滚。核对原记录、新文件与根事务状态，并检查授权失败时没有写入。
