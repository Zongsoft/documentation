---
description: "ClickHouse data driver deployment, connection configuration and ad hoc verification."
icon: database
---

# ClickHouse

Access ClickHouse through ClickHouse.Driver, connect to the columnar analysis database and adapt the expressions and import operations of the data engine. The application uses it through [Data Access Interfaces](../data-access.md) or [Data Services](../services.md), and the public mapping, conditions and data schema still follow the organization of the data engine.

| Item | value |
| --- | --- |
| source code directory | `Zongsoft.Data/drivers/clickhouse` |
| NuGet package | `Zongsoft.Data.ClickHouse` |
| Connection and Script Driver Key | `ClickHouse` |

## Deployment and Connection

Append the following snippet to the existing host's deployment manifest. If Data has been deployed, there is no need to declare the same package again; the driver's manifest, assembly and runtime dependencies should be delivered together, see [Deployment Tool](../../../tools/deployer.md).

{% code title="Existing host deployment manifest (append fragment)" %}
```ini
[plugins zongsoft data]
nuget:Zongsoft.Data

[plugins zongsoft data clickhouse]
nuget:Zongsoft.Data.ClickHouse
```
{% endcode %}

## Traceable Integration Example

The example below comes from the driver test fixture. Use an isolated test database to verify the connection settings and target tables before checking queries and writes through [Data Services](../services.md).

Source: [framework/Zongsoft.Data/drivers/clickhouse/test/DatabaseFixture.cs](https://github.com/Zongsoft/framework/blob/590979a3dc0e2d18d5d82831ce44d13cc852da9c/Zongsoft.Data/drivers/clickhouse/test/DatabaseFixture.cs#L23-L24) (excerpt from earlier revision 590979a3).

{% code title="DatabaseFixture.cs" %}
```csharp
this.ConnectionSettings = Configuration.ClickHouseConnectionSettingsDriver.Instance.GetSettings(CONNECTION_STRING);
this.Accessor = DataAccessProvider.Instance.GetAccessor("Test", new DataAccessOptions([this.ConnectionSettings]));
```
{% endcode %}

CONNECTION_STRING comes from the test environment; only settings parsing and accessor creation are excerpted here, and the test server address and credentials are not copied. Check the same directory fixtures, mappings and initialization conditions before running the test. The following offline test shows that extended settings are retained in Properties. Retaining text does not mean that the underlying driver must use these settings.

Source: [framework/Zongsoft.Data/drivers/clickhouse/test/ConnectionSettingsPropertiesTest.cs](https://github.com/Zongsoft/framework/blob/a6432f2d69ac3d80f625eaf0405b19eaa07e1cfa/Zongsoft.Data/drivers/clickhouse/test/ConnectionSettingsPropertiesTest.cs#L21-L28) (excerpt).

{% code title="ConnectionSettingsPropertiesTest.cs" %}
```csharp
public void UnknownPropertiesArePreserved()
{
	var settings = Configuration.ClickHouseConnectionSettingsDriver.Instance.GetSettings(
		"CircuitBreaker.Duration=00:01:00;CircuitBreaker.MaximumDuration=00:02:00");

	Assert.Equal("00:01:00", settings.Properties["CircuitBreaker.Duration"]);
	Assert.Equal("00:02:00", settings.Properties["CircuitBreaker.MaximumDuration"]);
}
```
{% endcode %}

Configure the host connection under `/Data/ConnectionSettings` with the `ClickHouse` driver key. The test fixture passes the settings directly. The host resolves the configured connection as described in [Connections and Data Sources](../connections.md). The script’s `driver` determines the SQL dialect for named commands. Switching connections does not translate handwritten SQL.

## Report Queries

The development version of `Zongsoft.Data.ClickHouse` 3.4.0 uses `Zongsoft.Data` 9.0.0 and `ClickHouse.Driver` 1.7.0. Target ClickHouse 26.9 as a baseline. Filters on related records require server support for correlated subqueries.

Entity queries support projections, optional joins, collection navigation, filters, ordering, distinct results, grouping, `HAVING` and paging. An unmatched optional relationship stays null and its related row count is zero. Sum, average, minimum and maximum return null without valid values. Sample variance and sample standard deviation require at least two valid values. The exact median uses memory proportional to the number of values in the group.

`Paging.Page` issues separate queries for the total and the page. Totals count groups or distinct projected rows as appropriate. Concurrent writes can change the data between queries. Include a unique key in the sort order for stable paging. Use `Paging.Limit` to fetch a slice without a total.

Use `driver="ClickHouse"` on the `script` element of a read-only `.mapping` command to express window functions and array filters in a single SQL statement. For a `Sales` table with `City String` and `Amount Decimal(18,4)`, declare `cities` as `string[]` and `minimum` as `decimal` and use the following script.

{% code title="Sales.sql" %}
```sql
SELECT City, count() AS Quantity, sum(Amount) AS Revenue,
	row_number() OVER (ORDER BY sum(Amount) DESC, City) AS Ranking
FROM Sales
WHERE City IN {cities:Array(String)} AND Amount >= {minimum:Decimal(18,4)}
GROUP BY City
ORDER BY Ranking
```
{% endcode %}

Use `{name:Type}` placeholders and parameter names without `@`. Supply values through `ExecuteAsync<T>` and match result properties to column aliases. Each query returns one result set. Stored procedures and output parameters are unsupported. The default `UseFormDataParameters=true` sends parameters as HTTP form data for long filter lists. If a proxy only accepts URL parameters, set it to `false` and check the request URL length limit.

## What Should You Pay Attention to with This Driver?

The ClickHouse 3.4.0 driver (in development) uses `bitNot`, `bitAnd`, `bitOr` and `bitXor` for bitwise operations. For example, `(~Flags & 7) = 3` compares the three low bits after inversion.

{% hint style="info" %}
💡 The example uses HTTP connection port, which should correspond to the protocol enabled on the server. Updates, deletions, and transaction expectations of analytical storage need to be confirmed separately, and all assumptions of traditional transactional data services cannot be directly migrated.
{% endhint %}

## How to Verify After Integration

Verify aggregation, pagination, time and numeric types with real query shapes, and then validate batch writes and subsequent visibility. For models that require frequent item-by-item updates, you should first check the target table engine, driver implementation, and server behavior.

Validation should cover a query, a set of actual written data, failure recovery, and then scale to production workloads. Common constraints can be checked against [Driver selection and acceptance](README.md), [Connection Configuration](../connections.md), and [Transactions and Consistency](../transactions.md).

For [container tests](README.md) in the development source tree, use `Zongsoft.Data.ClickHouse-pod.start.cmd`. The default local port is `8123`. Set `ZONGSOFT_CLICKHOUSE_TEST_CONNECTION_STRING` to use a separate test database.

## Project Resources

[source code directory](https://github.com/Zongsoft/framework/tree/main/Zongsoft.Data/drivers/clickhouse) · [Plugin Manifest](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/drivers/clickhouse/src/Zongsoft.Data.ClickHouse.plugin) · [Chinese project description](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/drivers/clickhouse/README.zh-Hans.md)
