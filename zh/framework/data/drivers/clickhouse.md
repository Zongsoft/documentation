---
description: ClickHouse 数据驱动的部署、连接配置与专项验证。
icon: database
---

# ClickHouse

通过 ClickHouse.Driver 访问 ClickHouse，连接列式分析数据库并适配数据引擎的表达式与导入操作。应用通过[数据访问接口](../data-access.md)或[数据服务](../services.md)使用它，公共的映射、条件和数据模式仍沿用数据引擎的组织方式。

| 项目项 | 值 |
| --- | --- |
| 源码目录 | `Zongsoft.Data/drivers/clickhouse` |
| NuGet 包 | `Zongsoft.Data.ClickHouse` |
| 连接及脚本驱动键 | `ClickHouse` |

## 部署与连接

把下面的片段追加到已有宿主的部署清单。如果已经部署 Data，不必再次声明相同包；驱动的清单、程序集及运行依赖应一起交付，参见[部署工具](../../../tools/deployer.md)。

{% code title="已有宿主部署清单（追加片段）" %}
```ini
[plugins zongsoft data]
nuget:Zongsoft.Data

[plugins zongsoft data clickhouse]
nuget:Zongsoft.Data.ClickHouse
```
{% endcode %}

## 可追溯的接入范例

下面的例子取自驱动测试夹具。使用独立的测试库验证连接设置和目标表，再通过[数据服务](../services.md)检查查询及写入行为。

来源：[framework/Zongsoft.Data/drivers/clickhouse/test/DatabaseFixture.cs](https://github.com/Zongsoft/framework/blob/590979a3dc0e2d18d5d82831ce44d13cc852da9c/Zongsoft.Data/drivers/clickhouse/test/DatabaseFixture.cs#L23-L24)（历史版本 590979a3 节选）。

{% code title="DatabaseFixture.cs" %}
```csharp
this.ConnectionSettings = Configuration.ClickHouseConnectionSettingsDriver.Instance.GetSettings(CONNECTION_STRING);
this.Accessor = DataAccessProvider.Instance.GetAccessor("Test", new DataAccessOptions([this.ConnectionSettings]));
```
{% endcode %}

CONNECTION_STRING 来自测试环境；此处只摘录设置解析与访问器创建，不复制测试服务器地址和凭据。运行测试前检查同目录夹具、映射和初始化条件。下列离线测试说明扩展设置保留在 Properties 中，保留文本不等于底层驱动一定使用这些设置。

来源：[framework/Zongsoft.Data/drivers/clickhouse/test/ConnectionSettingsPropertiesTest.cs](https://github.com/Zongsoft/framework/blob/a6432f2d69ac3d80f625eaf0405b19eaa07e1cfa/Zongsoft.Data/drivers/clickhouse/test/ConnectionSettingsPropertiesTest.cs#L21-L28)（节选）。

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

在宿主的 `/Data/ConnectionSettings` 中配置连接，驱动键为 `ClickHouse`。测试夹具直接传入连接设置，宿主按配置查找连接，详见[连接与数据源](../connections.md)。命名 SQL 的方言取决于脚本的 `driver`，切换连接不会翻译手写 SQL。

## 报表查询

开发版 `Zongsoft.Data.ClickHouse` 3.4.0 配套使用 `Zongsoft.Data` 8.5.0 和 `ClickHouse.Driver` 1.7.0。建议以 ClickHouse 26.9 为基线。使用关联筛选时，服务器需要支持相关子查询。

实体查询支持投影、可选关联、集合导航、条件筛选、排序、去重、分组、`HAVING` 和分页。未匹配的可选关联保留空值，关联计数为零。没有有效值的求和、平均值和极值返回空值。样本方差和样本标准差需要至少两个有效值。中位数按精确分位数计算，内存用量随组内数据量增加。

`Paging.Page` 分两次读取总数和当页数据。分组查询按组计数，去重查询按完整投影计数。并发写入可能让两次读取看到不同的数据。建议按包含唯一键的字段组合排序，只取一段数据时使用 `Paging.Limit`。

在 `.mapping` 的只读命令中为 `script` 指定 `driver="ClickHouse"`，使用单条原生 SQL 表达窗口函数和数组过滤。假设 `Sales` 包含 `City String` 和 `Amount Decimal(18,4)`，声明输入参数 `cities` 为 `string[]`、`minimum` 为 `decimal`，脚本可写成以下形式。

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

占位符使用 `{名称:类型}`，参数名不带 `@`。通过 `ExecuteAsync<T>` 传入参数并按列别名接收结果。每条命令返回一个结果集，不支持存储过程和输出参数。默认 `UseFormDataParameters=true`，通过 HTTP 表单发送参数，适合较长的筛选列表。若代理只接受 URL 参数，可设为 `false` 并核对请求地址长度限制。

## 此驱动需要注意什么

开发版 ClickHouse 驱动 3.4.0 使用 `bitNot`、`bitAnd`、`bitOr`、`bitXor` 计算按位表达式。例如，`(~Flags & 7) = 3` 对取反后的低三位进行比较。

{% hint style="info" %}
💡 示例使用 HTTP 连接端口，应与服务端启用的协议对应。分析型存储的更新、删除及事务预期需要单独确认，不能把传统事务数据服务的全部假设直接迁移过来。
{% endhint %}

## 接入后如何验证

用真实查询形状验证聚合、分页、时间和数值类型，再验证批量写入及后续可见性。需要频繁逐条更新的模型，应先核对目标表引擎、驱动实现和服务器行为。

验证应覆盖一条查询、一组实际写入数据及失败恢复，再扩展到生产负载。可对照[驱动选择与验收](README.md)、[连接配置](../connections.md)和[事务与一致性](../transactions.md)检查共同约束。

开发版源码的[容器测试](README.md)使用 `Zongsoft.Data.ClickHouse-pod.start.cmd`，默认连接本机 `8123` 端口。可用 `ZONGSOFT_CLICKHOUSE_TEST_CONNECTION_STRING` 指定独立测试库。

## 项目资源

[源码目录](https://github.com/Zongsoft/framework/tree/main/Zongsoft.Data/drivers/clickhouse) · [插件清单](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/drivers/clickhouse/src/Zongsoft.Data.ClickHouse.plugin) · [中文项目说明](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/drivers/clickhouse/README.zh-Hans.md)
