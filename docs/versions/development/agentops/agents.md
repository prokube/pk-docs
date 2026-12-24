# Agents

prokube runs agents on [kagent](https://kagent.dev/) 1.0. Agents and everything they use are Kubernetes resources in your workspace, managed on the pkui **Agents** page. Each conversation runs in its own isolated session on the platform's shared worker pool. For how conversations, sessions, and sandboxes relate, see the [AgentOps Glossary](glossary.md).

::: info kagent documentation
Upstream references:

- [kagent documentation](https://kagent.dev/docs)
- [kagent architecture (resources, runtimes, egress)](https://github.com/kagent-dev/kagent/tree/main/docs/architecture)
- [Model Context Protocol (MCP)](https://modelcontextprotocol.io/)
:::

## How an Agent Is Put Together

An agent combines a few resources. The create form shows each of them as a card:

| Card | kagent resource | Holds |
|---|---|---|
| **What the agent does** | `AgentTemplate` | Model, instructions, MCP tools, and [sub-agents](#sub-agents) |
| **Runs on** | `Harness` | The runtime: kagent, Codex, Claude, or your own image |
| **Network and credentials** | `EgressPolicy` | Hosts the agent may reach and the credentials injected for them |

By default the form creates a template just for the new agent and runs it on the workspace's `default` harness. Choose **Use a shared template** to let several agents share one template; a change to a shared template applies to all of them. Create a shared template with **Create template** on the **Templates** tab.

![Agent Overview tab with the cards What the agent does, Runs on with the badge Exports traces, and Network and credentials](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agents/agent-overview-runs-on-exports-traces-framed.png)

## The Agents Page

Each tab of the **Agents** page lists one kind of resource, such as agents or harnesses, with a button to create one. Select a name to open its page.

To write a resource as YAML, open its create form and select **Or edit YAML manifest directly**. To change an existing resource as YAML, select **View YAML**, then **Edit**.

## Typical Workflow

1. If needed, store an external provider API key as a Kubernetes Secret.
2. Choose an available **Model Configuration**, or create one.
3. Create the agent: instructions, model, tools, and what it may reach.
4. Test it in the chat.

### 1. Store the Provider API Key

Skip this step if you use a model an administrator granted to the workspace. Otherwise, store the API key in a Kubernetes Secret that agents may use:

- In the **Create model configuration** dialog, create the Secret next to **API key secret**. Agents can use it right away.
- Or open the user menu (top right) → **K8s Secrets** → **Add Secret**, store the key, for example `ANTHROPIC_API_KEY: sk-ant-...`, and select **Let Agents and sandboxes use this Secret**. See [Kubernetes Secrets](../platform/kubernetes.html#kubernetes-secrets).

Agents never see the key: prokube adds it to the model requests on the way out. Allowing a Secret applies to every agent and sandbox in the workspace.

### 2. Choose or Create a Model Configuration

Open the **Models** tab on the **Agents** page. Models an administrator granted to the workspace appear there automatically, with an API key Secret that prokube manages. See [External Models](../admin/external_models.html).

If no suitable configuration exists, click **Create model configuration** and pick a **Provider**:

| Provider | Use it for | API key Secret |
|---|---|---|
| OpenAI or OpenAI-compatible | OpenAI, other OpenAI-compatible APIs, and [self-hosted models](#self-hosted-models) | Optional; leave empty for endpoints without a key |
| Anthropic | Anthropic's API | Required |
| Ollama | An Ollama server outside the cluster, or Ollama Cloud | Only for Ollama Cloud |

If the selected Secret is not allowed for agents, saving fails. Select **Allow use** in the dialog, or ask a workspace editor who may change Secrets. For a Secret created outside prokube, its owner adds the label `prokube.ai/sandbox-credential=true`.

Other kagent providers, such as Gemini, Azure OpenAI, Mistral, AWS Bedrock, and Azure AI Foundry, can be configured in YAML, but prokube does not test them. Gemini on Vertex AI, Anthropic on Vertex AI, and SAP AI Core need credentials that agents cannot use, so agents with these models do not start.

#### Self-Hosted Models

Agents cannot call a model's own service address. They reach a model deployed with [LLM Serving](llm_serving.md) through its Agent Gateway route, with an API key:

1. Create an [API key](../platform/api_keys.html#create-a-key) scoped to the model, with the format `Authorization: Bearer <key>`.
2. Store the key in a Secret that agents may use, as in step 1.
3. Create a ModelConfig with the provider **OpenAI or OpenAI-compatible**, the model name the deployment serves, the key Secret, and as **Base URL** the route's address inside the cluster: `http://agentgateway-proxy.agentgateway-system.svc.cluster.local/svc/ai/<workspace>/models/<deployment-name>/v1`.

The agent's calls count as calls with your key. When the key expires or is deleted, the agent's model calls fail.

For a self-hosted model used with MCP tools, enable **automatic tool calling** in [LLM Serving](llm_serving.html#enable-tool-calling-for-agents).

### 3. Create the Agent

On the **Agents** tab, click **Create agent** and fill in the cards:

- **What the agent does:** model, instructions, and tools (see [MCP Tools](#mcp-tools)). **Sub-agents** lists other templates the agent can hand work to (see [Sub-Agents](#sub-agents)).
- **Runs on:** keep `default` unless you need another runtime (see [Runtimes](#runtimes)).
- **Network and credentials:** the hosts the agent may call and the credentials the gateway injects. The agent's model and MCP servers are always reachable. See [Network and Credentials](network_and_credentials.md).

To export the agent's traces, turn on **Export traces** in its harness. The setting applies to every agent on that harness; see [Agent Tracing](agent_tracing.md).

Saving starts a new revision of the agent. Preparing it can take about a minute; meanwhile the agent shows **Updating**, and new conversations still use the previous revision, so wait before you test a change. If the agent shows **Update failed**, its page shows the reason: fix the agent and save again. In both cases, chat keeps working on the previous revision. Existing conversations keep the revision they started on.

#### MCP Tools

Under **MCP tools**, select **Add an MCP server** and pick the server. Under **Tools**, choose the tools the agent may use, or choose none to give it every tool of the server, including tools the server adds later.

`gateway-mcp` serves the tools of all MCP servers and [Memory Stores](memory_stores.md) in the workspace, listed by server. With no tools chosen, the agent also gets the tools of servers deployed later. Servers connected by URL on the **MCP Servers** tab are separate entries; see [MCP Servers](mcp_servers.md#from-the-workspace).

![Create agent dialog with gateway-mcp added under MCP tools and its tool list open, with convert_time and get_current_time of the time server selected](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agents/agent-form-mcp-tool-picker-framed.png)

### 4. Test the Agent

Open the agent's **Chat** tab, available once the agent is **Ready**. **New session** starts a conversation; your earlier conversations are listed next to the chat. The page address includes the open conversation, so you can bookmark it.

Each tool call shows as **Used tool:** and the tool's name. Select it to see the arguments and the result, so you can check what the agent actually did.

![Agent chat with two conversations in the session list and a time_convert_time tool call expanded to show its arguments and result, followed by the agent's answer as a table](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agents/agent-chat-used-tool-expanded-framed.png)

A conversation started on an earlier revision is marked **Older version**. To use the agent's current revision, start a new session.

## Conversations

Each conversation runs in its own session. Sessions pause when idle and resume where they stopped. Only you see your conversations in prokube, but other workspace editors can copy them with `kubectl ate`, so don't treat a conversation as private from your workspace. A conversation without activity for seven days is removed from your list; deleted and removed conversations stay stored in the platform's database (see [Agent Administration](../admin/agents.md#security-model)).

## Shell and Files

Every agent has kagent's built-in tools: `bash`, and tools to read, write, edit, list, and search files. They run inside the conversation's session, with the agent's network and credential settings: commands reach only the hosts the agent may reach and never see the credentials the gateway injects (see [Network and Credentials](network_and_credentials.md)).

Files stay in the session when it pauses; running commands do not. The kagent runtime has `bash`, `git`, and the BusyBox tools, but no Python.

## Sub-Agents

A sub-agent is another template that the agent can hand work to. Select it under **Sub-agents** in **What the agent does** and describe when the agent should use it. Sub-agents work on the kagent, Claude, and Codex runtimes.

A sub-agent runs inside the calling agent's session, on its runtime, and with its network settings and credentials. It is not a separate agent: it has no chat, no conversations, and no A2A route of its own.

## Runtimes

| Runtime | Use it for | Notes |
|---|---|---|
| kagent | Most agents | The `default` harness; built-in `bash` and file tools |
| Claude | Coding tasks with Claude Code | Needs an Anthropic model configuration, your own or a granted Anthropic model; has its own shell (`bash`, `wget`, no Python) |
| Codex | Coding tasks with OpenAI Codex | Needs an OpenAI model configuration with **API format** set to **Responses**, or a granted OpenAI model |
| Own image | Agents you build yourself, for example with LangGraph | See [Own Images](#own-images) |

Models granted from Azure OpenAI, Mistral AI, or a custom OpenAI-compatible provider, and self-hosted models, work only on the kagent runtime. The agent form warns when the runtime can't use the selected model. **Create anyway** and **Save anyway** save the agent, but it doesn't run, and its page shows why.

Changing a harness's runtime in **View YAML** or a shared template's model can break the agents that use it in the same way. Before you save, the dialog lists the affected agents.

Create a runtime on the **Harnesses** tab, then select it in **Runs on**. The [`07-harnesses` example](https://github.com/prokube/examples/tree/main/kagent/07-harnesses) creates one agent on each.

Harnesses run on the platform's agent worker pool. If you write a Harness in YAML, keep its `workerPoolRef` at `name: agents`, `namespace: ate-workers`; prokube rejects any other pool.

### Own Images

An own image runs your agent code instead of the kagent runtime. It must:

- serve kagent's agent interface and store its tasks in kagent. The kagent Python packages provide the building blocks: `kagent-core` with `kagent-adk`, `kagent-langgraph`, `kagent-openai` or `kagent-crewai`. Their version must match the platform's kagent version.
- be referenced by digest (`registry/image@sha256:...`) in a Harness of type `byo`, with the command that starts it.
- be in a registry that allows anonymous pulls, or one an administrator allowed (see [Agent Images](../admin/agents.md#agent-images)). The workers pull images without Kubernetes pull secrets.
- trust the egress gateway's certificate authority from the bundle at `/run/kagent/egress/trust-bundle.pem`, so HTTPS calls with [injected credentials](network_and_credentials.md#add-a-credential) succeed.

The image gets its model and settings from the agent's template; API keys are added on the way out, as for other agents. The [`10-own-image` example](https://github.com/prokube/examples/tree/main/kagent/10-own-image) runs a LangGraph workflow this way.

## Call an Agent from Applications

External applications call an agent over A2A through Agent Gateway at `/svc/a2a/<workspace>/<agent>` with an API key scoped to that agent. Conversations started with a key belong to the key's owner. See [Agent Gateway](agent_gateway.md#agent-to-agent-routes) and [API Keys](../platform/api_keys.html).

Labs and other workloads with an Istio sidecar in the same workspace can call an agent without a key on the internal route; see [Agent-to-Agent Routes](agent_gateway.md#agent-to-agent-routes).

## Examples

The [kagent examples](https://github.com/prokube/examples/tree/main/kagent) show one capability per step: a basic agent, running code in the agent's shell, allowed hosts, injected credentials, MCP tools, delegation, Claude Code and Codex, calling an agent over A2A, tracing, and an own LangGraph image.

## Related Pages

- [AgentOps Glossary](glossary.md)
- [Network and Credentials](network_and_credentials.md)
- [MCP Servers](mcp_servers.md)
- [Agent Gateway](agent_gateway.md)
- [Sandboxes](sandboxes.md)
- [LLM Serving](llm_serving.md)
- [External Models](../admin/external_models.html)
- [Agents for Administrators](../admin/agents.md)
