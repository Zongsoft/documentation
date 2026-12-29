---
description: "Understand condition combinations and database-side expressions from moderator review and page views increment."
icon: book-open
---

# Conditions and Operands


Conditions determine which records are operable, and operand determines how fields are updated. Both should describe business constraints to avoid concurrent coverage caused by reading the value first and then calculating it in the application and then writing it back.

## Reuse a filter

This example targets the development versions of Core 8.10.0 and Data 8.5.0. Parse a filter once for a list query and a background export. Pass each query’s parameters to `Bind`. The example uses the `Zongsoft.Data` namespace.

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

The result is `StoreId IN [1, 3] AND Amount >= 100M`. Keep the template for the next query. A background job can store the bound condition with the [framework JSON serializer](../core/serialization.md). Check the caller’s access to stores independently when executing the query.

- For diagnostics, iterate over `expression.Terms`. Call `Term.ToString()` for the source span and references, `Field.ToString()` for the full field name, and `Parameter.ToString()` for the parameter name, value shape and input index.
- `Parse` retains input values by default. Set `ConditionBehaviors` for all terms or select a behavior per term during parsing. Missing parameters raise `DataArgumentException`. With `IgnoreNullOrEmpty`, nulls, blank strings and empty collections are skipped. If every term is omitted, the result is `null`.
- `IN @Stores` accepts a collection. `IN [@A, @B]` accepts separate scalars. If filtering removes all elements, the term is omitted. `BETWEEN @Period` accepts a `Range<T>`. Direct comparison and range parameters can be skipped. Parameters inside functions and calculations retain their values.
- With `IgnoreNull` disabled and `@Value` null, both `@Value = Approved` and `Approved = @Value` bind to `Approved = null`. The same rule applies to `!=`. Direct parameters on either side of `<`, `<=`, `>` or `>=` must have non-null values.
- `AND` binds more tightly than `OR`. Single-item groups use `AND(Id = 17)` or `OR(Id = 17)`. `TryGetValue` extracts unambiguous equalities only from individual conditions and AND chains. `LIKE` uses the supplied pattern.
- `!Enabled` is logical NOT. `~Flags` is the bitwise complement. When upgrading to Core 8.10.0, change any C# use of `~Operand` for logical NOT to `!Operand`. In `BETWEEN (100~500)`, `~` separates the bounds. The X format writes `==` as `=` and `*=` as `LIKE`. For example, `(~Flags & 7) = 3` matches `Flags = 4`.
- In `WHERE`, `HAVING` and update assignments, `&` and `|` apply logic to Booleans and bitwise operations to integers. The engine uses mapped fields, constants and `CAST` results to determine types. Mixing Booleans and integers raises `DataException`. For example, `Enabled & Approved = false` compares a Boolean result, while `Flags & 7 = 3` checks the three low bits of an integer. Only `+` concatenates strings.
- `Operand.Count()` and `Operand.Count("*")` both correspond to `#COUNT(*)`. In an ordinary filter, it counts all rows in the current entity independently of the outer filter. Use `#COUNT(* WHERE Enabled = true)` to limit the count. In `HAVING`, `#COUNT(*)` counts rows in the current group and takes no internal filter. Row counts ignore `DISTINCT`. After binding, `#COUNT(DISTINCT *)` formats as `#COUNT(*)`. A distinct count requires a field, as in `#COUNT(DISTINCT Id)`.
- `Operand.Count("Details.*")` corresponds to `#COUNT(Details.*)` and counts related rows for each parent. `#COUNT(Details.* WHERE Canceled = @Canceled)` filters the detail rows. Rows with a null `Price` still count. `#COUNT(Details.Price)` counts only rows with a non-null `Price`. `Operand.AggregateOperand.HasWildcard` is `true` for row counts and `false` for aggregates over a field. Related counts support one relationship level and are unavailable in `HAVING`.
- Standalone aggregates and grouped projections use `DataAggregate`. A `null` or empty name and `*` count parent rows. `Details.*` counts directly related rows. All these forms set `DataAggregate.HasWildcard` to `true`, require `Count` and ignore `distinct`. Specify a field to count distinct values.
- `Details EXISTS (Quantity > 0)` filters by related rows. `#SUM(Details.Amount WHERE Canceled = false)` sums a field one relationship away. The relationship and the aggregate’s own filter determine which rows the subquery includes. `CAST(#COUNT(Details.*) AS Int32) > 1` converts the related row count to an integer before comparing it. Support for regular functions and conversion targets depends on the driver.

Use `await accessor.CountAsync<Sale>("Details.*", criteria)` to count all detail rows matched by the selected sales. Use `Grouping.Group("StoreId").Count("Details.*")` to count them per store. The default column name is `DetailsCount`. Use `Count("Details.*", "Lines")` to specify an alias. Each match counts even if a detail field is null. No matches yield zero. Counting multiple navigations together preserves the parent row count and amount totals.

Related row counts require a single direct navigation with valid association keys. Required, optional and one-to-many relationships are supported. Query criteria filter parent rows. Association keys and mapping constraints determine which related rows match. An empty parent set yields zero without grouping keys and no groups with grouping keys.

Use `DataAggregate.Sum("Details.Amount")` or `Grouping.Group("StoreId").Average("Details.Price")` for fields on a direct collection navigation. Default column names are `DetailsAmountSum` and `DetailsPriceAverage`. Use `Count("Details.Price")` for non-null prices and `Count("Details.Price", true)` for distinct non-null prices. Averages and distinct values cover the entire business group. SQL Server preserves fractional averages for integer fields. When all values are null or no rows match, counts return zero and sums, averages and extrema return null. A parent filter such as `Details EXISTS (...)` selects parent records. Aggregates still include all their details that satisfy the mapping constraints.

For a paged `SELECT DISTINCT` query, the total counts distinct combinations of all projected columns, including nulls. Using `Count("Details.Price", true)` alone applies distinctness only to the price count.

Statistical functions depend on the database dialect. The SQLite driver does not provide median, standard deviation or variance. MySQL and SQL Server do not provide a simple median aggregate. PostgreSQL and TDengine use native percentile functions for median and reject distinct median values. Unsupported statistical functions throw `NotSupportedException`.

## Condition Combination: Only Moderators Can Review

Source: [src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L70-L85) (excerpt from earlier revision 9d61ac85).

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

The update runs only when all three conditions hold: the thread ID matches, the thread has not yet been approved, and the caller is a moderator. The data schema explicitly includes Post’s approval flag. Hiding a UI button is not sufficient; the service must enforce the action’s constraints.

## Existence Condition: Moderator Record in the Forum

Source: [src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L239-L244) (excerpt from earlier revision 9d61ac85).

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

Exists takes the Forum.Users relationship as the scope, and internally matches both the user number and the moderator logo. The navigation name comes from [mapping](mapping.md), not any SQL table name. The associated conditions together with the current SiteId form the complete business scope.

## Operand: the Number of Views Is Incremented on the Database Side

Source: [src/Services/ThreadService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ThreadService.cs#L183-L188) (excerpt from earlier revision 9d61ac85).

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

Operand.Field represents the current field value of the database. The addition operation is a write expression, which can reduce the contention window of reading first and then writing. Subsequent memory objects also increment the count to make this response consistent with the update that has already been performed; it is not a second database write.

## Tenant Conditions Cannot Be Replaced by the Caller

Source: [src/Data/DataValidator.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Data/DataValidator.cs#L81-L91) (excerpt from earlier revision 9d61ac85).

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

When a Discussions identity exists and the entity has a SiteId, the validator appends the current site condition. This constraint cannot be canceled even if the caller explicitly passes in other SiteIds. The authentication initialization path without the Discussions identity has different prerequisites, and it cannot be claimed that the authenticator alone covers all anonymous entrances.

Continue reading [Query](querying.md), [write](writing.md) and [Certification](../security/authentication.md).
