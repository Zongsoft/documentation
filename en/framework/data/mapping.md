---
description: "Explanation mapping with Forum composite key, topic body relationship and sequence number configuration of Discussions."
icon: table
---

# Mapping Files


.mapping maps the domain model to the database structure. It declares tables, keys, fields and navigation relationships, and can be delivered with business plugins; it does not create a database itself, nor perform migrations. The mapping for Discussions is placed in a single [Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/main/src/Zongsoft.Discussions.mapping), and the container name is Discussions.

## Choosing a mapping

This section applies to Zongsoft.Core 8.10.0 and Zongsoft.Data 8.5.0, both in development.

The root attribute `schema.name` selects the mapping. Missing or blank names select the default mapping. Sources with the same trimmed name are combined using a case-insensitive full match. The `container.name` attribute independently specifies the namespace of entities and commands. For example, the order entity in container `Shop` of mapping `Retail.Orders` is named `Shop.Order`.

An accessor uses an explicit `DataAccessOptions.Mapping` first, then a mapping with the accessor name. Only an unknown name selects the default mapping from the same collection. Missing entities, commands or navigation targets in the selected mapping cause errors. Both `Mapping.Get(name)` and `LoaderCollection.GetMapping(name)` return `null` for unknown nonempty names. Check the result before passing a required mapping to an accessor.

Standalone programs can use `new Mapping.LoaderCollection(new MetadataFileLoader(directory))` to read a directory. The first lookup assembles and validates all sources. Failed loads can be retried. Successful lookups return a stable instance per name. Accessors using that instance see complete definitions registered on it. Create a new collection to reread files.

Create separate entity properties for each mapping. A `port` accepts an entity name, optionally qualified by a namespace, or `Entity:Property`. The property must be declared directly on that entity. Each hop declares its own `port`. A scalar property ends the path.

 A navigation property's `Foreign` identifies its immediate entity. `GetTarget()` follows indirect associations to the final entity. Anchor paths, model properties and dictionary fields resolve subsequent members against that entity. Ordinary queries include its primary key for single-valued navigations. Grouped queries omit automatic key selection. Each constraint must reference a scalar property on the specified principal or foreign entity. An invalid reference prevents the whole collection from loading.

Each anchor in a composite association starts from the same parent entity. For example, `Owner.Id` and `Id` can link to different foreign keys. Anchors cannot depend on one another in a cycle. Single-table updates and updates to related collections cannot write through indirect associations. Multi-table updates and related deletes require each navigation along the path to be writable.

## The Forum Number Belongs to the Site

The following is the definition of the key and number attributes within the Forum entity. See the source file for peripheral entity declarations and other attributes.

The following is the definition of the key and number attributes within the Forum entity. See the source file for peripheral entity declarations and other attributes.

Source: [src/Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/529debb92d0f9f58665bab7a01a1711bfb818ae8/src/Zongsoft.Discussions.mapping#L197-L203) (excerpt).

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

The Forum key consists of SiteId and ForumId. ForumId uses an external serial number divided by SiteId. Forums with the same ForumId on another site cannot be regarded as the same object. The entity qualified name is Discussions.Forum and the physical table name is Discussions_Forum.

## How to Cite the Forum and Text in a Topic

Source: [src/Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/529debb92d0f9f58665bab7a01a1711bfb818ae8/src/Zongsoft.Discussions.mapping#L278-L281) (excerpt).

{% code title="Zongsoft.Discussions.mapping" %}
```xml
<complexProperty name="Forum" port="Forum">
	<link port="SiteId" />
	<link port="ForumId" />
</complexProperty>
```
{% endcode %}

The link.port of the relationship points to the target attribute, and the anchor refers to the current entity attribute. The above relationship is located in the ForumUser entity, see the source file for the complete context; the Forum navigation with the same name also exists in the topic. The composite key relationship should connect both site and forum numbers.

Source: [src/Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/529debb92d0f9f58665bab7a01a1711bfb818ae8/src/Zongsoft.Discussions.mapping#L330-L332) (excerpt).

{% code title="Zongsoft.Discussions.mapping" %}
```xml
<complexProperty name="Post" port="Post" multiplicity="!">
	<link port="PostId" />
</complexProperty>
```
{% endcode %}

The topic's Post is a required body post. ThreadService.OnInsert will include the Post navigation into the writing mode so that the model relationship can be handed over to the engine for processing; simply adding an attribute to the model will not automatically generate a database relationship.

## Scalars, Default Values, and Immutable Fields

Source: [src/Zongsoft.Discussions.mapping](https://github.com/Zongsoft/discussions/blob/529debb92d0f9f58665bab7a01a1711bfb818ae8/src/Zongsoft.Discussions.mapping#L293-L300) (excerpt).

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

String length, nullability and database type should be checked with the model and SQL at the same time. immutable is used to constrain the writing phase and cannot replace user authorization. The serial number mark # requires an external serial number service; the serial number divided by site also depends on the SiteId to be correctly assigned first, see [Sequence Generators](../core/common/sequence.md).

## Four SQL Scripts Are Not Automatically Compatible with Promises

The Discussions 1.1.0 candidate uses the [MySQL setup script](https://github.com/Zongsoft/discussions/blob/main/database/Zongsoft.Discussions-mysql.sql). `Message` and `UserMessage` share the module connection. `Discussions_UserMessage` references the message by `MessageId` and the user by `UserId`. Create these tables in the same MySQL database.

## Expansion and Verification

The multiplicity of complex attributes distinguishes between optional single values, required single values, and sets. When cascading writing is required, immutable and behaviors should be clearly reviewed; the default value must be [map loader](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/src/Metadata/Profiles/MetadataFileResolver.cs). XSD validation checks the format, and the actual driver validation checks the database semantics. The two cannot replace each other.

A misspelled key member can pass XSD validation. Check simple properties and composite key order. Resolve inherited members against the base entity first. See [offline checks](../../get-started/codex.md).

Discussions currently has no named SQL commands. This capability can continue to check the frame [MetadataCommandScriptorTest](https://github.com/Zongsoft/framework/blob/main/Zongsoft.Data/test/MetadataCommandScriptorTest.cs). Do not create another Answer or order statistics command for the forum.

Continue reading: [Data Schemas](schema.md), [Connection Configuration](connections.md), [write](writing.md).
