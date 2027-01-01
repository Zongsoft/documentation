---
description: SQLite 数据驱动的部署、连接配置与专项验证。
icon: database
---

# SQLite

通过 Microsoft.Data.Sqlite 访问进程内数据库。应用部署需要保留原生运行库，文件库还需要正确的目录和文件权限。应用通过[数据访问接口](../data-access.md)或[数据服务](../services.md)使用它，公共的映射、条件和数据模式仍沿用数据引擎的组织方式。

| 项目项 | 值 |
| --- | --- |
| 源码目录 | `Zongsoft.Data/drivers/sqlite` |
| NuGet 包 | `Zongsoft.Data.SQLite` |
| 连接及脚本驱动键 | `SQLite` |

## 部署与连接

把下面的片段追加到已有宿主的部署清单。如果已经部署 Data，不必再次声明相同包；驱动的清单、程序集及运行依赖应一起交付，参见[部署工具](../../../tools/deployer.md)。

{% code title="已有宿主部署清单（追加片段）" %}
```ini
[plugins zongsoft data]
nuget:Zongsoft.Data

[plugins zongsoft data sqlite]
nuget:Zongsoft.Data.SQLite
```
{% endcode %}

## 打开已安装的本地数据库

使用 `Zongsoft.Data.SQLite` 4.2.0 时，下面的连接设置要求数据库文件已存在。先将示例路径换成本机文件的绝对路径。安装程序负责创建表，运行进程需要读写文件和所在目录的权限。

{% code title="本地文件连接设置" %}
```text
Database=/srv/example/catalog.db;Mode=ReadWrite;ForeignKeys=true;Timeout=1s
```
{% endcode %}

`Database`、`DataSource`、`Data Source` 和 `Filename` 指向同一设置。选用其中一个名称即可。显式指定 `ReadWrite` 可避免路径错误时创建空库。示例用一秒的等待时间复现写锁竞争，部署时按实际负载设置。

## 可追溯的接入范例

Discussions 当前没有此驱动的数据库脚本，接入范例采用框架本驱动的测试项目。测试模型、映射和初始化脚本应作为一组使用，不能直接把其它方言的 Discussions 建表脚本视为兼容。

来源：[framework/Zongsoft.Data/drivers/sqlite/test/DatabaseFixture.cs](https://github.com/Zongsoft/framework/blob/a6432f2d69ac3d80f625eaf0405b19eaa07e1cfa/Zongsoft.Data/drivers/sqlite/test/DatabaseFixture.cs#L12-L13)（节选）。

{% code title="DatabaseFixture.cs" %}
```csharp
private static readonly string DATABASE_FILE = Path.Combine(AppContext.BaseDirectory, "test.db");
private static readonly string CONNECTION_STRING = $"DataSource={DATABASE_FILE};PRAGMA:optimize;PRAGMA:journal_mode=WAL;PRAGMA:synchronous=NORMAL;PRAGMA:temp_store=MEMORY;";
```
{% endcode %}

来源：[framework/Zongsoft.Data/drivers/sqlite/test/DatabaseFixture.cs](https://github.com/Zongsoft/framework/blob/a6432f2d69ac3d80f625eaf0405b19eaa07e1cfa/Zongsoft.Data/drivers/sqlite/test/DatabaseFixture.cs#L34-L35)（历史版本 a6432f2d 节选）。

{% code title="DatabaseFixture.cs" %}
```csharp
this.ConnectionSettings = Configuration.SQLiteConnectionSettingsDriver.Instance.GetSettings(CONNECTION_STRING);
this.Accessor = DataAccessProvider.Instance.GetAccessor("Test", new DataAccessOptions([this.ConnectionSettings]));
```
{% endcode %}

这里的 Test 是测试访问器名称，CONNECTION_STRING 和 DATABASE_FILE 来自同一夹具。该夹具会删除测试文件并执行初始化脚本，只能在测试输出目录中运行。SQLite 的 WAL 参数和 DuckDB 的文件路径都是现有测试的一部分，不意味着 Discussions 已经适配这两种数据库。

插件宿主的连接项仍放在 /Data/ConnectionSettings，驱动键使用本页索引中的规范名称。业务取得的访问器名称必须与部署配置对应；Discussions 按模块名取得访问器，测试夹具则在代码中显式传入连接设置。两条入口的区别见[连接与数据源](../connections.md)。命名 SQL 仍由其 script 的 driver 决定，切换连接不会翻译手写 SQL。

## 此驱动需要注意什么

配合开发版 Data 9.0.0 使用时，布尔字段上的 `&`、`|` 遵循 SQL 的三值逻辑，整数字段上的 `&`、`|` 执行按位运算。SQLite 驱动不支持 `^`，生成 SQL 时会抛出 `NotSupportedException`。

{% hint style="info" %}
💡 相对数据库路径受运行环境影响，应确认最终打开的文件位置。不同连接的内存库不一定共享数据；创建数据库文件也不代表业务表已经建立。
{% endhint %}

## 接入后如何验证

在独立测试库中用两条连接验证以下行为。

1. 让第一条连接更新带版本号的记录，暂不提交。第二条连接写入同一条记录并等到锁超时。分别测试第一条连接提交和回滚两种结果。
2. 释放写锁后，从新连接核对原操作标识和当前版本。若操作已提交，复用原结果。若已确认回滚，重试仍须携带原版本条件。
3. 启用 WAL 后，在一笔写入尚未提交时从独立连接做在线备份。恢复到新文件，运行 `PRAGMA integrity_check` 和 `PRAGMA foreign_key_check`。前者应只返回 `ok`，后者应返回零行。核对已提交的关联记录，并确认未提交的更改没有混入。

{% hint style="warning" %}
使用 [WAL](https://sqlite.org/wal.html) 时，让访问同一文件的进程运行在同一台主机上。在线备份应使用 [SQLite 备份接口](https://sqlite.org/backup.html)。只复制活动库的主文件可能遗漏已提交的更改。
{% endhint %}

验证应覆盖一条查询、一组实际写入数据及失败恢复，再扩展到生产负载。可对照[驱动选择与验收](README.md)、[连接配置](../connections.md)和[事务与一致性](../transactions.md)检查共同约束。

## 项目资源

[源码目录](https://github.com/Zongsoft/framework/tree/main/Zongsoft.Data/drivers/sqlite) · [插件清单](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/drivers/sqlite/src/Zongsoft.Data.SQLite.plugin) · [中文项目说明](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/drivers/sqlite/README.zh-Hans.md)
