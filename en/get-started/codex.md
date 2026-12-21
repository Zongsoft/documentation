---
description: "Use Zongsoft skills in your application repository and verify plugins, data and deployment against your dependencies."
icon: terminal
---

# Use Codex Skills

A Codex plugin supplies skills, examples and checks for developers. The host loads [business plugins](first-business-plugin.md) at runtime. Each kind has its own version and installation location. Your team needs the application repository, a compatible .NET SDK, published NuGet packages and the tools used by the project.

## Install from a team marketplace

To prepare a team marketplace from source, run `npm ci --ignore-scripts` followed by `npm run build` at the repository root and distribute the contents of `artifacts/build`. The build downloads pinned XSDs from GitHub and verifies their hashes. Plugins installed from the marketplace directory or a Git branch can validate manifests and data mappings offline. For `schema-mismatch`, check that the manifest uses the XSD from `zongsoft` and the mapping uses the one from `zongsoft-data`. The root element and namespace must match even when checking only XML structure.

For a local preview, keep the complete marketplace directory from your team, including hidden files. The commands below expect zongsoft-skills under the current directory, containing .agents/plugins/marketplace.json and plugins. Check command availability with `codex plugin --help`.

{% code title="InstallSkills.ps1" %}
```powershell
codex plugin marketplace add ./zongsoft-skills
codex plugin add zongsoft@zongsoft-agent-skills
codex plugin add zongsoft-hosting@zongsoft-agent-skills
codex plugin list --marketplace zongsoft-agent-skills
```
{% endcode %}

Add `zongsoft-data`, `zongsoft-tools` or `zongsoft-guidelines` with the same marketplace suffix as needed. Start a new conversation and identify the project and expected result. For a Git marketplace, run `codex plugin marketplace upgrade zongsoft-agent-skills` and verify installed versions. Teams pinned to a tag need to select the next tag explicitly.

## Ask for observable results

- **Business plugin**. Create a minimal plugin using the project's resolved packages. Check the [manifest](../framework/plugins/plugin-file.md) and [options](../references/option-files.md). Verify discovery, configuration and the first call separately.
- **Data**. Check key members in the [mapping](../framework/data/mapping.md) and the [schema](../framework/data/schema.md) projection. Preserve tenant filters. Without a test database, verify only mapping and projection.
- **Hosting**. Use the [deployment tool](../tools/deployer.md) to render two sites into separate temporary folders. Verify isolation with the [host deployment checks](../hosting/deployment.md).
- **Tools**. Preview the [deployment file](../references/deploy-files.md) in a temporary folder. Check target paths and missing assemblies while preserving the existing deployment.
- **Code style**. Explain the ZS diagnostic for the installed analyzer, limit fixes to this change and rebuild.

{% hint style="warning" %}
Installing skills leaves application dependencies unchanged. Obtain separate approval for deployment, migration, installation or container operations on real hosts. If the example versions differ, check project lock files and tool help first.
{% endhint %}
