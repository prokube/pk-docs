# Memory Stores

::: info Upstream documentation
For concepts that are not specific to prokube, use the upstream documentation:

- [Graphiti](https://github.com/getzep/graphiti) and its [MCP server](https://github.com/getzep/graphiti/tree/main/mcp_server)
- [Neo4j](https://neo4j.com/docs/)
- [pgvector](https://github.com/pgvector/pgvector)
:::

A memory store keeps what agents learn or need to look up across conversations and sessions. Agents read and write it through MCP tools. Each store runs in your workspace, and its data stays on a persistent volume in that workspace.

prokube offers two kinds of store:

| | **Graphiti + Neo4j** | **RAG + pgvector** (Experimental) |
|---|---|---|
| Keeps | Entities, facts, and relationships, with the time they were valid | Text chunks with their embeddings |
| Writes | An Extraction LLM turns each write into graph updates, asynchronously | Text is split and embedded immediately |
| Models | Extraction LLM and Embedding Model | Embedding Model |
| Document upload | No | `.txt` and Markdown files |

Use **Graphiti + Neo4j** when an agent should learn from conversations: preferences, decisions, and facts that change over time. Use **RAG + pgvector** to give agents a searchable set of documents and notes.

Memory is an optional platform component. If **Memory** is missing under **AgentOps** in the sidebar, ask your platform administrator to install it or to show it in [Platform Settings](../admin/platform_settings.html).

## Access

Every workspace member can use a store: workloads and agents in the workspace read and write it through its MCP tools, and so can external clients with an API key that has access to the store. See [Connect Agents and Clients](#connect-agents-and-clients). Workspace admins also deploy, upgrade, and delete stores, and upload and delete documents. Other members can open stores and see their connection details, diagnostics, logs, and events. Platform administrators also need a workspace role: the platform administrator role alone doesn't give access to a workspace's stores.

## Deploy a Store

![Memory page with a RAG + pgvector store under Deployed Memory Systems and the available systems under Create a Memory System](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/memory/memory-landing-page-framed.png)

1. Select the workspace and open **Memory**.
2. Under **Create a Memory System**, select **Graphiti + Neo4j** or **RAG + pgvector**.
3. Enter a **Store name**: lowercase letters, numbers, and hyphens, at most 40 characters. The name is part of the store's endpoint URLs and can't be changed later. If you delete a store but keep its data, its name stays taken; see [Delete a Store](#delete-a-store).
4. Choose a **Size preset**.
5. Configure the models: the **Extraction LLM** for Graphiti + Neo4j, and the **Embedding Model** for both kinds. See [Choose Models](#choose-models).
6. Select **Deploy Memory System**.

![Deploy Memory System dialog for Graphiti + Neo4j with the Small size preset, the Neo4j Community Edition note, and the Extraction LLM sources](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/memory/deploy-graphiti-neo4j-dialog-framed.png)

The store appears under **Deployed Memory Systems**. **Replica readiness** shows **Provisioning** until all of its components run, then **Ready**.

### Size Presets

The size preset sets CPU, memory, and persistent storage together. The dialog shows CPU and memory per component.

| Preset | Persistent storage | Intended for |
|---|---|---|
| **Tiny** | 5 GiB | Trials and demos |
| **Small** (default) | 20 GiB | Small workspaces |
| **Medium** | 50 GiB | Active teams |
| **Large** | 100 GiB | High-volume use |

A Graphiti + Neo4j store runs three components: Graphiti, its MCP server, and Neo4j. A RAG + pgvector store runs an MCP server and a PostgreSQL database.

### Choose Models

Each model section offers three sources:

- **External provider**: OpenAI, Azure OpenAI, Anthropic (Extraction LLM only), or an **OpenAI-compatible** API. prokube stores the **API key** in a Kubernetes Secret in the workspace. Leave **Provider Base URL** empty for the provider's default endpoint; for an OpenAI-compatible service, enter its `/v1` base URL.
- **Deployed model**: a **Ready** model from [LLM Serving](llm_serving.html) in the same workspace, a Text Generation model for the Extraction LLM or an Embedding model for the Embedding Model. No API key is needed.
- **Gateway model**: an external model your administrator granted to the workspace. See [External Models](../admin/external_models.html). For the Embedding Model, only models the administrator marked with the **Embeddings** capability are listed.

The Extraction LLM extracts entities and facts as structured output; use a capable instruction model. Size and models can't be changed after deployment, so pick an Embedding Model you can keep.

### Deploy from YAML

To review or adjust the manifests first, select **Generate YAML** instead of **Deploy Memory System**. Edit the manifests in **YAML Preview**, then select **Deploy from YAML**. For external providers, the preview shows `REPLACE_ME` instead of the API key; replace it before deploying. Only the resources the form generates are accepted.

You can also apply the manifests yourself, for example from GitOps. Copy them from **YAML Preview**, replace every `REPLACE_ME`: `api-token` with a random value, the other keys with the provider API keys. Then apply them to the workspace:

```bash
kubectl apply -n <workspace> -f <store>.yaml
```

prokube finds the store by its `prokube.ai/memory-store` label: it adds the network policy, the workspace MCP endpoint, and API-key access, and the store appears on the **Memory** page. To remove the store, delete the same manifests with `kubectl delete -n <workspace> -f <store>.yaml`.

## Connect Agents and Clients

Each store is exposed as an MCP server. Its endpoints are on the store's **Overview** tab.

![Page of a RAG + pgvector store with its readiness, health checks, and the Overview tab](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/memory/rag-store-overview-framed.png)

### From the Workspace

Workloads in the same workspace reach a store without an API key:

- **Workspace MCP endpoint**: the store's tools join the workspace's shared MCP endpoint, together with the tools of [MCP servers](mcp_servers.html#from-the-workspace). For kagent agents, select them under the managed `gateway-mcp` endpoint when you create or edit the agent.
- **Internal MCP endpoint**: the store's own address, for example `http://<store>-mcp.<workspace>.svc.cluster.local:8000/mcp/`.

A store accepts connections only from its own workspace and from platform components such as Agent Gateway.

### From Outside the Workspace

External clients call `https://<your-prokube-domain>/svc/mcp/<workspace>/<store>` with an [API key](../platform/api_keys.html) scoped to the store, to **All Memory stores**, or to **Full workspace access**. **All MCP servers** doesn't include memory stores.

Add a store to Claude Code:

```bash
claude mcp add --transport http <store> https://<your-prokube-domain>/svc/mcp/<workspace>/<store> \
  --header "Authorization: Bearer <api-key>"
```

Or to opencode:

```bash
opencode mcp add <store> --url https://<your-prokube-domain>/svc/mcp/<workspace>/<store> \
  --header "Authorization=Bearer <api-key>"
```

If the key was created with the `x-api-key` format, send `x-api-key: <api-key>` instead of the `Authorization` header.

### From Code

Any MCP client library works. With the [MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk) (`pip install 'mcp>=2.3'`), from a workload in the workspace:

```python
import asyncio
import json

from mcp import Client

URL = "http://<store>-mcp.<workspace>.svc.cluster.local:8000/mcp/"


async def main():
    async with Client(URL) as client:
        tools = await client.list_tools()
        print([tool.name for tool in tools.tools])


asyncio.run(main())
```

From outside the workspace, connect to the external URL with the API key in an HTTP client:

```python
import httpx2
from mcp.client.streamable_http import streamable_http_client

URL = "https://<your-prokube-domain>/svc/mcp/<workspace>/<store>"
http = httpx2.AsyncClient(headers={"Authorization": "Bearer <api-key>"})

async with Client(streamable_http_client(URL, http_client=http)) as client:
    ...
```

## Work with Graph Memory

Graphiti + Neo4j stores process writes asynchronously. `add_memory` queues a write and returns a task ID. The Extraction LLM then extracts entities and facts and adds them to the graph, which can take from seconds to minutes. An agent should confirm a write before it reports the information as saved.

| Tool | Use |
|---|---|
| `add_memory` | Queue a write and return its task ID. |
| `await_memory_write` | Wait up to 300 seconds for a write to finish. |
| `get_memory_write_status` | Check whether a write is `queued`, `running`, `succeeded`, or `failed`. |
| `list_failed_memory_writes` | List recent failed writes with their reason. |
| `get_memory_queue_status` | Show queued and running writes. |
| `get_status` | Check the database, the Embedding Model, and the write pipeline. |

Search, read, and delete tools, such as `search_nodes` and `search_memory_facts`, come from the upstream [Graphiti MCP server](https://github.com/getzep/graphiti/tree/main/mcp_server).

With a client from [From Code](#from-code), write a fact, wait for it, and search:

```python
write = await client.call_tool("add_memory", {
    "name": "answer-style",
    "episode_body": "Alice prefers short answers in German.",
})
task = json.loads(write.content[0].text)

done = await client.call_tool("await_memory_write", {"task_id": task["taskId"]})
print(json.loads(done.content[0].text)["status"])

facts = await client.call_tool("search_memory_facts", {
    "query": "How does Alice want answers?",
    "group_ids": ["<workspace>"],
})
print(facts.content[0].text)
```

A write that doesn't finish within 5 minutes fails. Queued and running writes are lost when the store's MCP server restarts; finished writes are stored in Neo4j and survive restarts.

Writes go to a group, by default named after the workspace. Agents can pass `group_id` to keep memories apart, for example per project. Groups organize data; they don't restrict access.

## Work with RAG Memory

RAG + pgvector stores split text into chunks and embed it on write.

| Tool | Use |
|---|---|
| `add_memory` | Store text, with an optional `id`, `source`, and `metadata`. Writing an existing `id` replaces that item. |
| `search_memory` | Return the most similar chunks for a query: 5 by default, up to 50. |
| `list_memory` | List the most recently stored items. |
| `delete_memory` | Delete one item by ID. |
| `get_status` | Check the database and the Embedding Model, with item and chunk counts. |

Search only returns chunks created with the store's current Embedding Model.

With a client from [From Code](#from-code):

```python
await client.call_tool("add_memory", {
    "text": "Invoices are due within 30 days.",
    "source": "handbook",
})

result = await client.call_tool("search_memory", {"query": "payment terms", "limit": 3})
print(result.content[0].text)
```

### Manage Documents

Open the store and select **Documents**. **Uploaded Documents** lists files added there, not items written through `add_memory`. Workspace admins can upload and delete documents; other members can view the list.

To upload or replace documents:

1. Select **Add documents** and choose up to 10 files. Upload starts as soon as you select them; there's no separate submit step.
2. Wait for **Adding documents...** to finish. The page reports how many documents were added, refreshes the list, and shows any per-file errors.
3. To replace a document, upload a file with exactly the same filename. It replaces the stored content and embeddings rather than adding a second document.

Each file must be UTF-8 text with a `.txt`, `.md`, or `.markdown` extension, no larger than **1 MiB per file**. Empty files and binary content are rejected. PDFs and other document formats aren't supported. A batch can partly succeed: correct the failed files and select them again.

To delete documents, select their checkboxes, select **Delete selected documents**, review the filenames, and confirm with **Delete documents**. This removes their content and embeddings. Other documents and items written through `add_memory` aren't changed.

## Change a Store

Size and models are fixed at deployment. To change them, delete the store and deploy it again, then write the memory again.

### Upgrade Settings

When a prokube release changes the generated configuration of memory stores, the list shows **Update available** and the store page shows **Updated Memory settings are available**. Select **Upgrade Settings** to apply the new configuration. Data and credentials are kept; components can restart. For Graphiti + Neo4j, wait until the **Processing Backlog** on the **Diagnostics** tab is **Idle**, so no queued write is lost.

## Delete a Store

Select **Delete** on the store page or in the list, and confirm with **Delete Memory System**. This deletes the store's workloads and credentials and revokes API-key access to it.

What happens to the data depends on the kind of store:

- **Graphiti + Neo4j**: the Neo4j volume is kept unless you select **Delete persistent data**.
- **RAG + pgvector**: the PostgreSQL database keeps running, with its items, uploaded documents, and storage, unless you select **Delete persistent data**.

Kept data keeps using storage, and a kept database also uses CPU and memory. While it exists, you can't deploy a new store with the same name: choose another name, or delete the kept data first. To delete it later, delete the PersistentVolumeClaim `data-<store>-neo4j-0` or the PostgresCluster `<store>-pgvector` in the workspace, or ask your administrator.

## Security and Operations

- Every workload in the workspace and every API key with access to a store can read, write, and delete everything in it. Inside the workspace, the store's MCP endpoint and Neo4j need no credentials. Keep data that must stay apart in separate workspaces.
- Graphiti + Neo4j sends every write to the Extraction LLM. Both kinds send stored text and search queries to the Embedding Model. With an external provider, or a gateway model that calls an external service, memory content leaves the cluster. Use [deployed models](llm_serving.html) to keep it inside.
- Provider API keys are stored in the store's Secret, shown as **Secret** on the **Overview** tab.
- Include store volumes in your [backup plan](../admin/backup_restore.html). Neo4j Community Edition has no online backup.
- Each store reserves CPU, memory, and storage in the workspace. Delete stores that are no longer used.

## Troubleshooting

| Symptom | Check |
|---|---|
| Store stays **Provisioning** | Check **Events** and **Logs**. Verify the workspace quota and that the cluster can provide the storage. |
| **Operational health** is **Degraded** | The message names the failing check. For a model failure, check the model's API key, base URL, and name on the **Overview** tab. |
| A Graph Memory write never appears in search | Check **Recent Failed Writes** on the **Diagnostics** tab. The reason names the cause, for example rejected credentials or a provider rate limit. Write the information again after fixing it. |
| **Gateway model** lists no models | Ask your administrator to grant the workspace a model. For the Embedding Model, the model also needs the **Embeddings** capability. |
| Deleting fails with a message about an API key | Follow the message: edit the key under **API Keys** and select **Repair scopes**, or ask its owner or an administrator. |

## Related Pages

- [MCP Servers](mcp_servers.html)
- [Agents](agents.html)
- [LLM Serving](llm_serving.html)
- [API Keys](../platform/api_keys.html)
- [Gateway Usage](../platform/gateway_usage.html)
- [External Models](../admin/external_models.html)
