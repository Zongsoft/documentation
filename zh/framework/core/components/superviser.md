---
description: 监测进程内的采集器，按键注册、判断失活并取消监测。
icon: eye
---

# 监视器

`Superviser<T>` 通过活动报告和连续错误次数监测进程内的采集器。应用可以按键查找或移除对象，通过事件了解监测关系的变化，并自行安排设备重连。

## 注册与键的含义

来源：[framework/Zongsoft.Core/test/unit/Components/SuperviserTest.cs](https://github.com/Zongsoft/framework/blob/20399236a9f54aaf4db9e67559dfae175bd8a176/Zongsoft.Core/test/unit/Components/SuperviserTest.cs#L21-L29)（节选）。

{% code title="SuperviserTest.cs" %}
```csharp
private void Initialize(int count = 2)
{
	for(int i = 0; i < count; i++)
	{
		var name = $"S{i + 1}";
		_superviser.Supervise(name, new MySupervisable(name));
		_superviser.Supervise(name, new MySupervisable(name));
	}
}
```
{% endcode %}

示例使用 `Superviser<string>` 监测测试对象 `MySupervisable`。同一键注册两次，只产生一轮监测，`Count` 只增加一次。

## 取消监测与对象通知

来源：[framework/Zongsoft.Core/test/unit/Components/SuperviserTest.cs](https://github.com/Zongsoft/framework/blob/20399236a9f54aaf4db9e67559dfae175bd8a176/Zongsoft.Core/test/unit/Components/SuperviserTest.cs#L47-L66)（节选）。

{% code title="SuperviserTest.cs" %}
```csharp
public void TestUnsupervise()
{
	this.Initialize(2);

	Assert.True(_superviser.Unsupervise("S1", out var observable));
	Assert.NotNull(observable);
	Assert.IsType<MySupervisable>(observable);
	Assert.Equal("S1", ((MySupervisable)observable).Name);
	Assert.True(((MySupervisable)observable).IsUnsupervised(TimeSpan.FromSeconds(10)));
	Assert.False(_superviser.Contains("S1"));

	Assert.True(_superviser.Unsupervise("S2", out observable));
	Assert.NotNull(observable);
	Assert.IsType<MySupervisable>(observable);
	Assert.Equal("S2", ((MySupervisable)observable).Name);
	Assert.True(((MySupervisable)observable).IsUnsupervised(TimeSpan.FromSeconds(10)));
	Assert.False(_superviser.Contains("S2"));

	Assert.Equal(0, _superviser.Count);
}
```
{% endcode %}

`Unsupervise` 成功后，调用方可以通过 `out` 参数取得原对象。此时原注册已移除，业务方仍负责释放对象。

## 并发行为

下列约定适用于尚未发布的 Zongsoft.Core 开发版本。

`Supervise` 返回共享监视凭证 `ISupervision<T>`。同键注册以首个实例为准，使用 `ReferenceEquals(handle.Observable, collector)` 判断是否是自己的采集器。遇到键冲突时，请勿释放已有凭证。任一持有者释放凭证都会取消这一轮监测。失效后 `Observable` 返回空，旧凭证不能取消同键新注册。

可以监测已经运行的采集器。订阅初始化期间也可以取得共享凭证，`Supervised` 表示订阅已经建立。初始化失败撤销本轮注册，不发布配对事件。注册键的哈希值和相等性须稳定，比较操作应快速、无副作用且不回调监视器。

`Supervisable<T>` 同时接受一个观察者。同一观察者可复用已生效的订阅。并发或重入初始化会抛出 `System.InvalidOperationException`。派生类可以重写 `OnSubscribed` 和 `OnUnsupervised`。开始异步工作时保存本轮 `Observer`，避免旧操作向新注册报告。监测生效前的数据和错误不补发。

- `Observer?.OnNext(value)` 报告活动或心跳，清零连续错误次数。轮询采集器应在成功读取后报告活动。只触发业务数据事件不会续期。
- `Observer?.OnError(error)` 报告错误并刷新活动时间。监视器的 `OnError` 按本次报告时的连续错误次数判断，返回 `true` 结束本轮监测。
- `Observer?.OnCompleted()` 立即结束本轮订阅。主动释放订阅凭证不发送完成通知。

报告直接转发，并发或重入的回调可能重叠。完成和取消均不等待正在执行的报告。请让回调快速返回，由业务方协调同一实例的停止、重连和复用。注册包装对象时，如需对象级选项和取消通知，包装对象也要实现 `ISupervisable<T>` 并负责传递这些信息。

## 生命周期与适用边界

对象的 `Options` 优先于监视器默认值。每轮订阅开始时确定 `Lifecycle`，默认 60 秒，零禁用失活检查，负数无效。默认每秒检查一次。查询、枚举和重复注册不会续期，迟到的报告不能恢复已过期的注册。`ErrorLimit` 默认为 -1，表示不限次数，设为 0 时首次错误即结束监测。建议每轮监测期间保持配置稳定。

取消原因包括手动移除或清空（`Manual`）、故障（`Failed`）、失活（`Inactived`）和主动完成（`Completed`）。取消时先释放订阅凭证，再通知对象，最后触发 `Unsupervised`。在 `Supervised` 期间取消会立即移除注册，等通知返回后执行清理。若凭证在取消后才返回，由注册方释放。

事件和取消通知失败写入诊断，已经完成的注册或取消仍然生效。单独取消时，凭证释放异常在通知完成后抛给调用方。批量、扫描及延迟清理会记录异常并继续处理。

监视器只管理进程内的监测关系。业务方负责释放采集器以及决定是否重连或重新注册。释放监视器后不能新增注册或事件处理器。参见[服务所有权](../services/locating.md)和[通知](../common/notification.md)。

## 运行采集器范例

使用 .NET 11 SDK 按[范例说明](https://github.com/Zongsoft/framework/blob/20399236a9f54aaf4db9e67559dfae175bd8a176/Zongsoft.Core/samples/superviser/README.zh-Hans.md)启动交互终端。采集器每 2 秒报告一次数据。依靠数据报告保活时，失活期限应大于采样周期，并给调度延迟留出余量。

1. 输入 `create R --lifecycle:10s --errors:0 --reconnect`，再输入 `open R` 开始采集。
2. 输入 `pause R`，在到期前输入 `heartbeat R`。心跳刷新活动时间并清零连续错误次数。`info R` 显示采样仍然暂停，最后采样时间保持不变。
3. 输入 `error R` 触发 `Failed`。范例程序等待两秒后重新打开原实例并注册。失活（`Inactived`）也会触发同样的重连流程。
4. 输入 `remove R` 只取消该采集器的监测。在等待期间执行此命令也会取消重连。`close R`、`reset` 和退出程序同样会取消相应的重连。

自动重连由范例程序提供，默认关闭。业务应用可以在 `Unsupervised` 事件中按取消原因安排后续操作。
