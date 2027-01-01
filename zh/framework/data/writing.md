---
description: 以帖子投票、主题审核和浏览记录说明真实写入及其副作用。
icon: book-open
---

# 写入操作


数据写入既改变记录，也可能影响统计、审核状态和文件存储。Discussions 将这些规则放在业务服务中；调用者应优先使用服务动作，而不是从控制器直接修改表。

## 新建模型并写入投票

来源：[src/Services/PostService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/PostService.cs#L50-L83)（历史版本 9d61ac85 节选）。

{% code title="PostService.cs" %}
```csharp
public bool Upvote(ulong postId, byte value = 1)
{
	if(value == 0)
		value = 1;

	var userId = this.Principal.Identity.GetIdentifier<uint>();

	using(var transaction = new Transaction())
	{
		this.DataAccess.Delete<Post.PostVoting>(
			Condition.Equal(nameof(Post.PostVoting.PostId), postId) &
			Condition.Equal(nameof(Post.PostVoting.UserId), userId));

		this.DataAccess.Insert(Model.Build<Post.PostVoting>(voting =>
		{
			voting.PostId = postId;
			voting.UserId = userId;
			voting.Value = (sbyte)Math.Min(value, (sbyte)100);
			voting.Timestamp = DateTime.Now;
		}));

		//如果帖子投票统计信息更新成功
		if(this.SetPostVotes(postId))
		{
			//提交事务
			transaction.Commit();

			//返回成功
			return true;
		}
	}

	return false;
}
```
{% endcode %}

Discussions 1.1.0 的 `UpvoteAsync` 在事务中删除旧投票并写入新记录。`SetPostVotesAsync` 成功后才等待 `CommitAsync`。投票值限定在 1 到 100，统计按记录数计算。

## 删除也需要业务范围

上面的 Delete 同时指定 PostId 与 UserId：删除的是当前用户对当前帖的旧票。缺少其中一个条件都会扩大影响范围。通用 Delete API 不能替代当前身份与目标资源的授权判断。

## 更新主题状态

来源：[src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L103-L109)（历史版本 9d61ac85 节选）。

{% code title="ThreadService.cs" %}
```csharp
public bool SetLocked(ulong threadId, bool value)
{
	return this.DataAccess.Update<Models.Thread>(new
	{
		IsLocked = value,
	}, Condition.Equal(nameof(Models.Thread.ThreadId), threadId) & GetIsModeratorCriteria()) > 0;
}
```
{% endcode %}

锁定是一个明确的业务动作，版主条件和主题编号一起控制更新。字段的意义、回复入口是否检查锁定，以及界面反馈，需要按完整调用链核对；仅设置 IsLocked 不等于所有自定义写入入口都会自动阻止回复。

## 选择更新条件

多行记录要改成同一个值时，可以用一次 `UpdateAsync` 指定更新内容和匹配条件。每项的条件或新值都不同时，由业务服务逐项调用 `UpdateAsync`。这些更新必须一起成功时，将它们放在同一事务中，并在提交前按业务规则检查受影响的行数。

更新同一父记录下的多条子记录时，可以调用子服务的 `UpdateManyAsync(key, items, ...)`。`key` 指定父键，每项提供定位子记录所需的其余键值和要修改的字段。子服务在同一事务内逐项更新，返回受影响的总行数。

## 新增或更新浏览记录

来源：[src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L283-L293)（历史版本 9d61ac85 节选）。

{% code title="ThreadService.cs" %}
```csharp
private void SetHistory(ulong threadId)
{
	//新增或更新当前用户对指定主题的浏览记录（自动递增浏览次数）
	this.DataAccess.Upsert<History>(new
	{
		UserId = this.Principal.Identity.GetIdentifier<uint>(),
		ThreadId = threadId,
		ViewedCount = Operand.Field(nameof(History.ViewedCount)) + 1,
		MostRecentViewedTime = DateTime.Now,
	});
}
```
{% endcode %}

Upsert 围绕浏览记录键执行新增或更新，同时递增 ViewedCount。是否支持相应写入表达式取决于数据库驱动；不要把一种驱动的 SQL 形式推广到全部数据库。

## 内容文件与数据库不是同一事务

外置正文先写文件，再将路径写入数据库。事务写入确认回滚后清理新文件。提交结果未知时，保留文件并核对路径。详见[文件系统](../core/io.md)与[事务](transactions.md)。

Discussions 没有直接调用 IDataAccessor.Import 的业务流程；批量导入能力仍需独立验证站点字段、权限和重复数据策略。
