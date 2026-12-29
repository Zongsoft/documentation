---
description: 从版主审核与浏览量递增理解条件组合和数据库端表达式。
icon: book-open
---

# 条件与操作元


条件决定哪些记录可操作，操作元决定字段怎样更新。二者都应描述业务约束，避免先读出值再在应用中计算后写回造成并发覆盖。

## 复用筛选条件

以下用法适用于开发版 Core 8.10.0 和 Data 8.5.0。列表查询和后台导出可以共用一次解析的结果，每次调用 `Bind` 传入本次参数。示例使用 `Zongsoft.Data` 命名空间。

{% code title="Filter.cs" %}
```csharp
var expression = Condition.Expression.Parse(
	"StoreId IN @Stores AND Amount BETWEEN (@Min~@Max)",
	ConditionBehaviors.IgnoreNullOrEmpty);

var criteria = expression.Bind(new Zongsoft.Collections.Parameters
{
	["Stores"] = new[] { 1, 3 },
	["Min"] = 100M,
	["Max"] = null,
});

var text = criteria.ToString("X");
var restored = Condition.Expression.Parse(text).Bind();
```
{% endcode %}

结果是 `StoreId IN [1, 3] AND Amount >= 100M`。原表达式继续用于下次查询。后台任务可以将绑定后的条件交给[框架 JSON 序列化器](../core/serialization.md) 保存。执行时应独立校验调用者能访问的门店范围。

- 调试时遍历 `expression.Terms`。调用 `Term.ToString()` 查看条件项的位置和引用，调用 `Field.ToString()` 查看完整字段名，调用 `Parameter.ToString()` 查看参数名称、值形态和输入位置。
- `Parse` 默认保留输入值。可统一指定 `ConditionBehaviors` 或在解析时按条件项选择。缺失参数会引发 `DataArgumentException`。启用 `IgnoreNullOrEmpty` 后会忽略空值、空白字符串和空集合。所有条件都被忽略时返回 `null`。
- `IN @Stores` 接受集合，`IN [@A, @B]` 接受独立的标量。过滤后没有元素时忽略该项。`BETWEEN @Period` 接受 `Range<T>`。比较或范围中的直接参数可忽略，函数和运算内部的参数保留原值。
- 未启用 `IgnoreNull` 时，若 `@Value` 为空，`@Value = Approved` 与 `Approved = @Value` 均绑定为 `Approved = null`，`!=` 同理。`<`、`<=`、`>`、`>=` 两侧的直接参数都不能绑定空值。
- `AND` 优先于 `OR`。单项集合写成 `AND(Id = 17)` 或 `OR(Id = 17)`，`TryGetValue` 只从独立条件和 AND 链提取确定的等值。`LIKE` 使用传入的匹配模式。
- `!Enabled` 表示逻辑非，`~Flags` 表示按位取反。升级到 Core 8.10.0 时，若原有 C# 代码用 `~Operand` 表示逻辑非，请改用 `!Operand`。`BETWEEN (100~500)` 中的 `~` 分隔范围边界。`==` 和 `*=` 在 X 格式中分别写为 `=` 和 `LIKE`。例如 `(~Flags & 7) = 3` 可匹配 `Flags = 4` 的记录。
- 在 `WHERE`、`HAVING` 和更新赋值中，`&` 和 `|` 对布尔值执行逻辑运算，对整数执行按位运算。字段映射、常量和 `CAST` 的结果参与类型判断。布尔值和整数混用会引发 `DataException`。例如 `Enabled & Approved = false` 比较两个布尔字段的运算结果，`Flags & 7 = 3` 检查整数的低三位。字符串拼接仅使用 `+`。
- `Operand.Count()` 和 `Operand.Count("*")` 均对应 `#COUNT(*)`。在普通筛选中，它独立统计当前实体的全部行，可用 `#COUNT(* WHERE Enabled = true)` 限定计数范围。在 `HAVING` 中，`#COUNT(*)` 统计当前组的行数，不接受内部筛选。行计数忽略 `DISTINCT`。`#COUNT(DISTINCT *)` 绑定后写为 `#COUNT(*)`。去重计数须指定字段，如 `#COUNT(DISTINCT Id)`。
- `Operand.Count("Details.*")` 对应 `#COUNT(Details.*)`，统计每条主记录的关联行数。`#COUNT(Details.* WHERE Canceled = @Canceled)` 在明细上筛选。即使 `Price` 为空，该行也参与行计数。`#COUNT(Details.Price)` 只统计 `Price` 非空的行。`Operand.AggregateOperand.HasWildcard` 在按行计数时为 `true`，按字段聚合时为 `false`。关联计数限一层，不用于 `HAVING`。
- 独立聚合和分组投影使用 `DataAggregate`。`null`、空名称和 `*` 统计主记录，`Details.*` 统计直接关联的明细行。以上写法的 `DataAggregate.HasWildcard` 均为 `true`，只允许 `Count`，并忽略 `distinct`。按字段去重时请指定具体字段。
- `Details EXISTS (Quantity > 0)` 按关联过滤。`#SUM(Details.Amount WHERE Canceled = false)` 对一层关联求和，聚合子查询的筛选范围由关联和自身的过滤条件确定。`CAST(#COUNT(Details.*) AS Int32) > 1` 将关联行数转为整数后再比较。普通函数及转换目标类型的支持取决于驱动。

使用 `await accessor.CountAsync<Sale>("Details.*", criteria)` 统计符合条件的销售记录所匹配的明细总行数。使用 `Grouping.Group("StoreId").Count("Details.*")` 按门店统计，默认列名为 `DetailsCount`。可用 `Count("Details.*", "Lines")` 指定别名。每次匹配都计数，明细字段为空也计入。没有匹配明细时返回零。多个导航同时计数不会重复计算主表行数和金额。

关联行计数只接受一层具有有效关联键的直接导航，支持单值、可选和一对多关联。主查询条件筛选主记录，关联键和映射约束决定匹配的明细。空主表在无分组键时返回零，有分组键时不返回分组。

用 `DataAggregate.Sum("Details.Amount")` 或 `Grouping.Group("StoreId").Average("Details.Price")` 聚合一层直接集合导航的字段。默认列名分别为 `DetailsAmountSum`、`DetailsPriceAverage`。`Count("Details.Price")` 只计非空价格，`Count("Details.Price", true)` 统计不同的非空价格。平均值和去重都以整个业务分组为范围。SQL Server 对整数字段求平均值时保留小数部分。无匹配或全为空时，计数为零，求和、平均值和极值为空。主表的 `Details EXISTS (...)` 只筛选主记录，聚合仍统计这些记录的全部符合映射约束的明细。

分页查询使用 `SELECT DISTINCT` 时，总数按所有返回列的不同组合计算，包含空值。仅对某个字段使用 `Count("Details.Price", true)` 时，去重只影响该字段的计数。

统计函数取决于数据库方言。当前 SQLite 驱动不提供中位数、标准差和方差。MySQL、SQL Server 不提供普通中位数聚合。PostgreSQL、TDengine 的中位数采用原生百分位数函数，不接受去重。驱动无法表达的统计函数会抛出 `NotSupportedException`。

## 条件组合：只有版主能审核

来源：[src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L70-L85)（历史版本 9d61ac85 节选）。

{% code title="ThreadService.cs" %}
```csharp
public bool Approve(ulong threadId)
{
	var criteria = Condition.Equal(nameof(Models.Thread.ThreadId), threadId) &
	               Condition.Equal(nameof(Models.Thread.Approved), false) &
	               GetIsModeratorCriteria();

	return this.DataAccess.Update<Models.Thread>(new
	{
		Approved = true,
		ApprovedTime = DateTime.Now,
		Post = new
		{
			Approved = true,
		}
	}, criteria, "*,Post{Approved}") > 0;
}
```
{% endcode %}

主题编号、尚未批准、版主资格同时成立才更新。Post 的批准标志由数据模式显式包含。不能只在界面上隐藏按钮；服务本身也需要表达动作约束。

## 存在性条件：论坛中的版主记录

来源：[src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L239-L244)（历史版本 9d61ac85 节选）。

{% code title="ThreadService.cs" %}
```csharp
private Zongsoft.Data.Condition GetIsModeratorCriteria()
{
	return Condition.Exists("Forum.Users",
	         Condition.Equal(nameof(Forum.ForumUser.UserId), this.Principal.Identity.GetIdentifier<uint>()) &
	         Condition.Equal(nameof(Forum.ForumUser.IsModerator), true));
}
```
{% endcode %}

Exists 以 Forum.Users 关系为范围，内部同时匹配用户编号和版主标志。导航名来自[映射](mapping.md)，不是任意 SQL 表名。关联条件与当前 SiteId 一起构成完整业务范围。

## 操作元：浏览次数在数据库端递增

来源：[src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L183-L188)（历史版本 9d61ac85 节选）。

{% code title="ThreadService.cs" %}
```csharp
//递增当前主题的累计阅读量并更新最后查看时间
this.DataAccess.Update<Models.Thread>(new
{
	TotalViews = Operand.Field(nameof(Models.Thread.TotalViews)) + 1,
	ViewedTime = DateTime.Now,
}, Condition.Equal(nameof(Models.Thread.ThreadId), thread.ThreadId));
```
{% endcode %}

Operand.Field 表示数据库当前字段值。加一运算属于写入表达式，可以减少先读取再写入的竞争窗口。随后的内存对象也会增加计数，目的是让本次响应与已经执行的更新一致；它不是第二次数据库写入。

## 租户条件不能由调用方替换

来源：[src/Data/DataValidator.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Data/DataValidator.cs#L81-L91)（历史版本 9d61ac85 节选）。

{% code title="DataValidator.cs" %}
```csharp
public ICondition Validate(IDataAccessContextBase context, ICondition criteria)
{
	if(UserIdentity.Current == null)
		return criteria;

	//调用方提供的站点条件不能替代当前身份的站点约束。
	if(HasProperty(context, Fields.SiteId))
		criteria &= Condition.Equal(Fields.SiteId, UserIdentity.Current.SiteId);

	return criteria;
}
```
{% endcode %}

在存在 Discussions 身份且实体有 SiteId 时，验证器追加当前站点条件。调用方显式传入其他 SiteId，也不能取消这个约束。没有 Discussions 身份的认证初始化路径有不同前提，不能据此声称验证器独自覆盖所有匿名入口。

继续阅读[查询](querying.md)、[写入](writing.md)和[认证](../security/authentication.md)。
