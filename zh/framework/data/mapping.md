---
description: 以 Discussions 的论坛复合键、主题正文关系和序号配置解释映射。
icon: table
---

# 映射文件


.mapping 把领域模型映射到数据库结构。它声明表、键、字段与导航关系，可以随业务插件交付；它本身不创建数据库，也不执行迁移。Discussions 的映射放在单个 [Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/main/src/Zongsoft.Discussions.mapping) 中，容器名是 Discussions。

## 选择映射

以下用法适用于开发版 Zongsoft.Core 8.10.0 和 Zongsoft.Data 8.5.0。

根元素的 `schema.name` 指定映射名，省略或空白表示默认映射。加载器将同名来源归并，名称去除首尾空白后忽略大小写完整匹配。`container.name` 独立指定实体和命令的命名空间。例如，在 `Retail.Orders` 映射的 `Shop` 容器中，订单实体的限定名是 `Shop.Order`。

访问器先使用显式传入的 `DataAccessOptions.Mapping`，否则查找与访问器同名的映射。只有查无此名才使用该集合的默认映射。选中映射后，缺少实体、命令或关联目标会报错。独立读取时，`Mapping.Get(name)` 和 `LoaderCollection.GetMapping(name)` 对未知的非空名称返回 `null`，需要指定某套映射时先检查返回值。

独立程序可以用 `new Mapping.LoaderCollection(new MetadataFileLoader(directory))` 读取指定目录。首次查找会装配并校验全部来源，失败后可重试。成功后，同名查找得到同一实例。向它登记的完整定义对使用它的访问器可见。重新读取文件时创建新集合。

不同映射应分别创建实体属性。`port` 可以指定实体（含命名空间）或 `实体:属性`。冒号后只能指定该实体直接声明的一个属性。连续跳跃时，每一级分别声明自己的 `port`。到达单值属性后不能继续展开。

导航属性的 `Foreign` 指向直接关联的实体，`GetTarget()` 返回沿跳跃关联到达的最终实体。关联锚点的后续字段、模型和字典的导航字段均按最终实体解析。普通查询为单值导航补齐最终实体的主键，分组查询不自动补键。关联约束必须引用对应主表或从表的单值属性，否则整批映射加载失败。

关联锚点相对于当前实体解析。复合关联的每个锚点各自从该实体出发，例如 `Owner.Id` 和 `Id` 可以分别关联不同的外键。锚点之间不能循环依赖。单表更新和关联集合更新不支持跨跳跃关联写入。多表更新和关联删除要求路径上的每一级导航都可写。

## 论坛编号属于站点

下面是 Forum 实体内部的键与编号属性定义，外围 entity 声明及其他属性见源文件。

下面是 Forum 实体内部的键与编号属性定义，外围 entity 声明及其他属性见源文件。

来源：[src/Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/529debb92d0f9f58665bab7a01a1711bfb818ae8/src/Zongsoft.Discussions.mapping#L197-L203)（节选）。

{% code title="Zongsoft.Discussions.mapping" %}
```xml
<key>
	<member name="SiteId" />
	<member name="ForumId" />
</key>

<property name="SiteId" type="uint" nullable="false" />
<property name="ForumId" type="ushort" nullable="false" sequence="#(SiteId)" />
```
{% endcode %}

Forum 的键由 SiteId 与 ForumId 组成。ForumId 使用按 SiteId 分域的外部序号，不能把另一个站点相同 ForumId 的论坛视为同一个对象。实体限定名是 Discussions.Forum，物理表名为 Discussions_Forum。

## 主题怎样引用论坛和正文

来源：[src/Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/529debb92d0f9f58665bab7a01a1711bfb818ae8/src/Zongsoft.Discussions.mapping#L278-L281)（节选）。

{% code title="Zongsoft.Discussions.mapping" %}
```xml
<complexProperty name="Forum" port="Forum">
	<link port="SiteId" />
	<link port="ForumId" />
</complexProperty>
```
{% endcode %}

关系的 link.port 指向目标属性，anchor 指当前实体属性。上述关系位于 ForumUser 实体中，完整上下文见源文件；相同名字的 Forum 导航也存在于主题中。复合键关系应同时连接站点与论坛编号。

来源：[src/Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/529debb92d0f9f58665bab7a01a1711bfb818ae8/src/Zongsoft.Discussions.mapping#L330-L332)（节选）。

{% code title="Zongsoft.Discussions.mapping" %}
```xml
<complexProperty name="Post" port="Post" multiplicity="!">
	<link port="PostId" />
</complexProperty>
```
{% endcode %}

主题的 Post 是必需的正文帖。ThreadService.OnInsert 会把 Post 导航包含进写入模式，才能将模型关系交给引擎处理；仅给模型新增一个属性不会自动产生数据库关系。

## 标量、默认值与不可变字段

来源：[src/Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/529debb92d0f9f58665bab7a01a1711bfb818ae8/src/Zongsoft.Discussions.mapping#L293-L300)（节选）。

{% code title="Zongsoft.Discussions.mapping" %}
```xml
<property name="ThreadId" type="ulong" nullable="false" sequence="#" />
<property name="SiteId" type="uint" nullable="false" immutable="true" />
<property name="ForumId" type="ushort" nullable="false" />
<property name="Title" type="nvarchar" length="50" nullable="false" />
<property name="Acronym" type="varchar" length="50" nullable="true" />
<property name="Summary" type="nvarchar" length="500" nullable="true" />
<property name="Tags" type="nvarchar" length="100" nullable="true" />
<property name="PostId" type="ulong" nullable="false" />
```
{% endcode %}

字符串长度、可空性和数据库类型要同时与模型、SQL 核对。immutable 用来约束写入阶段，不能代替用户授权。序号标记 # 需要外部序号服务；按站点分域的序号还依赖 SiteId 先被正确赋值，见[序号器](../core/common/sequence.md)。

## 四种 SQL 脚本不是自动兼容承诺

Discussions 1.1.0 候选版使用 [MySQL 建库脚本](https://github.com/Zongsoft/discussions/blob/main/database/Zongsoft.Discussions-mysql.sql)。`Message` 和 `UserMessage` 都使用模块的连接。`Discussions_UserMessage` 通过 `MessageId` 引用消息，通过 `UserId` 引用用户。请将这些表建在同一 MySQL 数据库中。

## 扩展与校验

复杂属性的 multiplicity 区分可选单值、必需单值和集合。需要级联写入时应明确审核 immutable 与 behaviors；默认值必须以[映射加载器](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/src/Metadata/Profiles/MetadataFileResolver.cs)为准。XSD 验证检查格式，实际驱动验证检查数据库语义，两者不能互相替代。

例如，XSD 允许 key 中引用一个拼错的成员名。逐项核对简单属性和复合键顺序，继承映射需合并基实体后再判断。参见[离线校验](../../get-started/codex.md)。

Discussions 当前没有命名 SQL 命令。该能力可继续查阅框架 [MetadataCommandScriptorTest](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/test/MetadataCommandScriptorTest.cs)，不要为论坛另造 Answer 或订单统计命令。

继续阅读：[数据模式](schema.md)、[连接配置](connections.md)、[写入](writing.md)。
