---
description: "Understand transaction boundaries, commits, and external side effects from publishing topics and update statistics."
icon: book-open
---

# Transactions and Consistency


Discussions 1.1.0 inserts the topic, links its content post and updates statistics in `ThreadService.OnInsertAsync`. The historical excerpt below illustrates the business boundary. With Core 8.8.0, use `await using` and await `CommitAsync` or `RollbackAsync`.

Source: [src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L200-L234) (excerpt from earlier revision 9d61ac85).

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

## Why Create a Transaction Here

The method first confirms that the topic body exists and includes the Post navigation into the data schema. Then insert the relationship between the topic and the text, then update the statistics of the forum and author to which it belongs, and finally submit it. If the insertion is unsuccessful, it will return directly and Commit will not be executed.

The service coordinates resources through an ambient transaction. See [Core Transactions](../core/data/transactions.md) for participant registration, nested scopes and final status.

## Statistics Also Belong to Business Status

SetMostRecentThread updates the forum's last post information, author's cumulative number of topics, and recent topic information. If you only copy Insert and miss these steps, the topic will exist but the list summary and personal statistics will be inconsistent.

## Transaction Coverage

The root transaction completes ambient sessions in Data 8.3.0. Writable named commands execute and process later result sets before commit. Finish streaming, dispose readers and return leases before awaiting completion. For multiple connections, check each participant’s result.

In the Discussions 1.1.0 candidate, the service controls when to commit. To publish a topic, `ThreadService` prepares the content, inserts the topic, links the first post, updates statistics and then commits. For a regular reply, `PostService` updates statistics. Publishing uses one transaction scope even when the text is stored inline.

For post updates, feedback writes and message writes, `SaveContentAsync` opens an additional transaction scope only for external content. A failed file write in a nested scope marks the root transaction as rollback-only. Once the file is closed, the service registers rollback cleanup. If the root transaction has already started completing, the service attempts to delete the new file and stops before writing to the database. Otherwise it commits after the data operation and its callbacks succeed and at least one row is affected.

`MessageService.SendAsync` writes the message and its recipient records to the same MySQL database. It does not commit the message if the recipient write throws or affects zero rows. The root transaction determines the final outcome even after a child scope ends. The service attempts to delete the new file after a confirmed root rollback. For `Undetermined` or `Partial` results, keep the file and check the stored path first.

## Verify This Path

Use an isolated site and a temporary database to check the topic, content, forum summary and author statistics after publication. Simulate failures during insertion, statistics updates and the `Executed` callback. Test outer rollback separately. Check the original record, new file and root transaction status. Verify that authorization failures cause no writes.
