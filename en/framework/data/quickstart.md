---
description: "Query along the Discussions forum to verify mappings, identities, connections, and results."
icon: play
---

# Run Your First Data Query

For the first query, use Discussions which already has a forum interface. The premise is [Business plugin has been deployed](../../get-started/deploy-first-plugin.md), and the host is connected to its own isolation environment.

## 1. Check the Real Data Contract

For the Discussions 1.1.0 candidate, compare `Models/Forum.cs`, [Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/main/src/Zongsoft.Discussions.mapping) and the [MySQL setup script](https://github.com/Zongsoft/discussions/blob/main/database/Zongsoft.Discussions-mysql.sql). `Forum` uses a composite key of `SiteId` and `ForumId`. External sequences require a sequence service. Configure one MySQL data source for the module so that messages and recipient records share a transaction.

Database scripts may rebuild objects and should be reviewed first and executed only on temporary databases. The mapping file does not automatically create these tables.

## 2. Verify Accessor, Connection and Identity

This example targets the development versions of `Zongsoft.Core` 9.0.0 and `Zongsoft.Data` 9.0.0. In the Discussions module, resolve the shared accessor by module name.

```csharp
private IDataAccessor _accessor;
public IDataAccessor Accessor => _accessor ??= this.Services.ResolveRequired<IDataAccessorProvider>().GetAccessor(this.Name);
```

The accessor name is Discussions. The connection configuration and driver must allow the accessor to select the correct data source; the identity needs to include the Discussions scheme and SiteId, see [Connection Configuration](connections.md) and [Certification](../security/authentication.md).

## 3. Use Forum Requests in the Repository

The following only excerpts the request line, omitting Host and Authorization; page is the environment variable in the original request, provided by your request tool:

Source: [docs/http/forum.http](https://github.com/Zongsoft/discussions/blob/529debb92d0f9f58665bab7a01a1711bfb818ae8/docs/http/forum.http#L2-L2) (excerpt).

{% code title="forum.http" %}
```http
GET /Discussions/Forums?page={{page}} HTTP/1.1
```
{% endcode %}

This request reads the forum collection. Visibility rules are handled by the ForumService, and site conditions are supplemented by data validators; an empty collection may indicate that there is no data in the current scope, not necessarily a query failure.

## 4. Follow the Service Check Results

Source: [src/Services/ForumService.cs](https://github.com/Zongsoft/discussions/blob/9d61ac85f1eba68d33d25211e33f7ae920590e0b/src/Services/ForumService.cs#L83-L90) (excerpt from earlier revision 9d61ac85).

{% code title="ForumService.cs" %}
```csharp
public IEnumerable<Models.Thread> GetPinnedThreads(ushort forumId, string schema, Paging paging = null)
{
	return this.DataAccess.Select<Models.Thread>(
		Condition.Equal(nameof(Models.Thread.ForumId), forumId) &
		Condition.Equal(nameof(Models.Thread.IsPinned), true) &
		Condition.Equal(nameof(Models.Thread.Visible), true),
		schema, paging, Sorting.Descending(nameof(Models.Thread.ThreadId)));
}
```
{% endcode %}

This is the actual call to read the pinned topic in the same module: conditions, data schema, pagination and sorting all have clear sources. After understanding the interface collection query, you can set breakpoints in this method and data filter to observe how the accessor works.

## Success Criteria and Troubleshooting

Confirm that the request enters the correct controller, the accessor selects the expected connection, the data only belongs to the current site, the field shape conforms to the schema, and the unaudited body is not exposed. Use independent test data for further writes and transaction verification; do not treat a successful SELECT as acceptance of the entire forum business.

Check the mapping deployment when the entity cannot be found; check the plugin when the driver cannot be found; check the data source when the connection cannot be made; check the dependent assembly when the serial number service is missing. More reading: [mapping](mapping.md), [Query](querying.md), [service](services.md).
