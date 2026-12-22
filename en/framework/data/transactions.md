---
description: "Understand transaction boundaries, commits, and external side effects from publishing topics and update statistics."
icon: book-open
---

# Transactions and Consistency


Discussions 1.1.0 inserts the topic, links its content post and updates statistics in `ThreadService.OnInsertAsync`. The historical excerpt below illustrates the business boundary. With Core 8.9.0, use `await using` and await `CommitAsync` or `RollbackAsync`.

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

The service coordinates resources through an ambient transaction. See [Core Transactions](../core/data/transactions.md) for session registration, nested scopes and final status.

## Statistics Also Belong to Business Status

SetMostRecentThread updates the forum's last post information, author's cumulative number of topics, and recent topic information. If you only copy Insert and miss these steps, the topic will exist but the list summary and personal statistics will be inconsistent.

## Transaction Coverage

The following behavior applies to Data 8.4.0 with Core 8.9.0. The root transaction owns the database session. Clearing or copying `TransactionContext.Parameters` cannot reset the session or transfer it to another transaction.

An ambient transaction selects a writable source (`Write` or `All`) even for its first read. It reuses that session. Requests fail before execution if no writable source is available or another source is required.

Within an ambient transaction, a `Paginated` handler or an `await foreach` loop can issue another command on the same session. The engine buffers the remaining results on demand and releases the physical reader. The original query can continue enumerating and issuing dependent queries. Page large queries because the buffer has no size limit.

Finish enumeration before explicitly committing or rolling back the root transaction to avoid `InvalidOperationException`. If buffering fails, the new command does not run and the root transaction cannot commit. This also applies to logical commits when the source disables database transactions.

When the source declares `ITransactionFeature.Suppressed`, an ambient transaction accepts queries, existence checks, aggregates and read-only named commands. The session participates in logical completion and notifications. Mutations, writable commands and ordinary imports throw `NotSupportedException`. An explicit independent import using `DataImportOptions.TransactionSuppressed` does not occupy the root session and survives an outer rollback. Use `TransactionContext.SuppressAsync` to run other independent work outside the ambient scope.

`DataSession.Completion` reports the outcome and error as `EnlistmentResult.Status` and `Exception`. Application code checks the [root transaction status](../core/data/transactions.md). Early disposal of a session can cause a root commit to fail. Verify persisted data if the outcome is unknown. The framework reports cleanup and notification failures separately.

In Discussions 1.2.0, the service controls when to commit. To publish a topic, `ThreadService` prepares the content, inserts the topic, links the first post, updates statistics and then commits. For a regular reply, `PostService` updates statistics. Publishing uses one transaction scope even when the text is stored inline.

For post updates, feedback writes and message writes, `SaveContentAsync` opens an additional transaction scope only for external content. Discussions 1.2.0 requires a file provider that honors `FileMode.CreateNew` and rejects writes to existing paths. If writers can target the same path concurrently, the provider must create files atomically. A failed file write in a nested scope marks the root transaction as rollback-only. Once the file is closed, the service registers rollback cleanup. If the root transaction has already started completing, the service attempts to delete the new file and stops before writing to the database. Otherwise it commits after the data operation and its callbacks succeed and at least one row is affected.

`MessageService.SendAsync` writes the message and its recipient records to the same MySQL database. It does not commit the message if the recipient write throws or affects zero rows. The root transaction determines the final outcome even after a child scope ends. The service attempts to delete the new file after a confirmed root rollback. For an `Undetermined` result, keep the file and check the stored path first.

## Verify an Uncertain Commit

If the application needs to verify a lost commit response, it can write a receipt in the same database transaction as the business data. Use the business scope, target record, actor and operation ID as the unique key. Store the original request conditions and the actual result. A later operation may have updated the target, so its current version cannot identify which request succeeded.

If the root transaction returns `Undetermined`, leave the transaction scope. Use a separate cancellation token with a timeout to read the receipt in a new session against the authoritative database. Return the stored result only if the original conditions match and the result is internally consistent. Report a conflict if the same key has different conditions. If the receipt is missing or corrupt, or the query times out, keep the outcome unresolved and avoid automatic retries. The receipt covers only writes in that database transaction. Check external files separately.

## Verify This Path

Use an isolated site and a temporary database to check the topic, content, forum summary and author statistics after publication. Simulate failures during insertion, statistics updates and the `Executed` callback. Test outer rollback separately. Check the original record, new file and root transaction status. Verify that authorization failures cause no writes.
