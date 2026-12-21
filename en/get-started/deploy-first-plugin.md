---
description: "Deploy the Discussions field and web plugin along with the existing hosting solution."
icon: rocket
---

# Deploy Your First Plugin

Use the Web host from hosting revision 4f68307f with .NET 11 and published Discussions packages. Prepare isolated database, identity and file storage settings. The package-based path requires no framework or discussions checkout. For offline practice, see [Use Codex Skills](codex.md).

## 1. Confirm That the Existing Solution Already Contains Business Plugins

Source: [hosting/web/web.deploy](https://github.com/Zongsoft/hosting/blob/4f68307f4f1a6a88f6c43f33c8e8e370588260f2/web/web.deploy#L33-L35) (excerpt from revision 4f68307f).

{% code title="web.deploy" %}
```ini
[plugins zongsoft discussions]
nuget:Zongsoft.Discussions@0.13.0
nuget:Zongsoft.Discussions.Web@0.13.0
```
{% endcode %}

0.13.0 is the package version locked by this revision, which does not mean that it will always be the latest on NuGet. The domain library and web library are deployed together; data, security and other public plugins are provided by the remaining entries in the same scheme.

## 2. Distinguish Between Host Publishing and Business Construction

Run this in hosting/web/default. Disable local assembly references to restore the host dependencies from NuGet. The entry point is Zongsoft.Hosting.Web.dll.

{% code title="Publish a real web host" %}
```powershell
dotnet publish Zongsoft.Hosting.Web.csproj -c Release -f net11.0 -p:ZongsoftFrameworkPathReferenced=false -o ./out
```
{% endcode %}

This command only prepares the host run file. Locally built discussions will not automatically replace NuGet 0.13.0 in the deployment manifest; see [Business plugin](first-business-plugin.md) for local source code building steps.

## 3. Prepare the Configuration for the Isolation Environment

Review the site .env, web/.env, the environment and network settings under .deploy/default and the templates in .deploy/.shared. Use isolated test settings. Check mappings, drivers and database scripts against [First Query](../framework/data/quickstart.md).

Preview the deployment with Deployer 8.1.0. This writes a report in the current directory and may access package feeds.

{% code title="Collect plugins from hosting/web/default" %}
```powershell
dotnet deploy .deploy --source:. --output:./out --dry-run --report:plan.json --host:web --site:default --scheme:default --environment:development --network:internal --debug:off --edition:Release --framework:net11.0 --platform:win --architecture:x64
```
{% endcode %}

Select the platform, architecture and network for the target. Review the plan, package feeds and output. In the isolated directory, remove `--dry-run` and rerun to write the files. Provision the test database separately.

## 4. Check Whether the Local Modification Has Entered the Runtime Directory

When using a NuGet manifest, the in-package version is run. To debug local modifications, after stopping the host, update the DLL/PDB built by discussions and the corresponding plugin, option, and mapping to out/plugins/zongsoft/discussions, and retain the Web template directory. You cannot mix old packages and new source code and still troubleshoot according to the same version.

See [Deployment File Format](../references/deploy-files.md) for a list of domain and web resources. After deployment you should see both plugin manifests, realm mapping, options and user list templates.

## 5. Start from the Runtime Directory and Verify

{% code title="Start the web host" %}
```powershell
Set-Location ./out
dotnet ./Zongsoft.Hosting.Web.dll
```
{% endcode %}

The listening address is provided by the host configuration. Confirm /Application first, and then verify the forum interface with a read-only query of [forum.http](https://github.com/Zongsoft/discussions/blob/main/docs/http/forum.http). 401/403, 404, connection failure and empty results represent different problems. Check them layer by layer according to [Run and Debug](run-and-debug.md).

This path connects the business dependencies in the configuration. Offline compilation and regression checking during the document migration phase cannot replace a complete deployment acceptance of your environment.
