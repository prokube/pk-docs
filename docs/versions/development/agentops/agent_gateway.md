# Agent Gateway

Agent Gateway is the shared data plane for model, MCP, and agent traffic in prokube. It connects agent runtimes to configured models and workspace tools, and exposes selected services to other applications. prokube builds this layer on [agentgateway](https://agentgateway.dev/) and the Kubernetes Gateway API.

::: info Upstream references
- [Agentgateway overview](https://agentgateway.dev/docs/kubernetes/latest/about/overview/)
- [LLM consumption](https://agentgateway.dev/docs/kubernetes/latest/llm/about/)
- [MCP connectivity](https://agentgateway.dev/docs/kubernetes/latest/mcp/about/)
- [Virtual MCP](https://agentgateway.dev/docs/kubernetes/latest/mcp/virtual/)
- [Kagent integration](https://agentgateway.dev/docs/kubernetes/latest/integrations/web-uis/kagent/)
- [Agentgateway observability](https://agentgateway.dev/docs/kubernetes/latest/observability/otel-stack/)
:::

This page explains how prokube uses Agent Gateway for agent workloads. For public paths, API-key scopes, and client authentication, see [Agent Gateway](../platform/agent_gateway.html) in Foundation and [API Keys](../platform/api_keys.html).

## Controlled Agent Traffic

<ControlledFlowsDiagram />

Agent Gateway provides common routing between the main parts of an agent workload:

- **Agent to model:** a kagent Agent uses its selected Model Configuration to reach a self-hosted or administrator-managed model.
- **Agent to tool:** workspace MCP endpoints are federated behind Agent Gateway and exposed to kagent through a `RemoteMCPServer`.
- **Agent to agent:** kagent agents are reachable over Agent2Agent (A2A) routes.
- **Application to service:** internal applications and authenticated external clients can call models, MCP servers, and agents through stable workspace routes.

prokube creates and maintains the required gateway backends, routes, workspace isolation policies, and kagent references when supported resources are created through pkui.

## Model Access

Every declarative agent references a kagent `ModelConfig`. How its traffic reaches the model depends on the configuration's origin:

| Model path | How it is connected |
|---|---|
| Model deployed through [LLM Serving](llm_serving.html) | prokube creates an OpenAI-compatible route to the in-cluster model. You create a `ModelConfig` for that route with an API key scoped to the model; see [Agents: Self-Hosted Models](agents.html#self-hosted-models). |
| Administrator-managed external model | The `ModelConfig` points to an internal Agent Gateway provider route. Provider credentials remain centrally managed, and access is granted per workspace and model. |
| User-created external `ModelConfig` | The agent calls the provider directly. prokube adds the API key from the workspace Secret on the way out. These calls do not pass Agent Gateway. |

Workspace users select an available Model Configuration when creating an [Agent](agents.html). Administrators manage centralized providers and workspace model grants under [External Models](../admin/external_models.html).

## MCP Federation and Tool Selection

prokube combines the MCP endpoints available in a workspace into a federated Agent Gateway backend. kagent discovers that backend through the workspace `RemoteMCPServer` named `gateway-mcp`. This gives agents one stable MCP connection even when the set of workspace MCP servers changes.

When configuring an Agent, you can either:

- select individual discovered tools, which stores their names in the Agent's `mcpServer.toolNames` field; or
- attach the complete `RemoteMCPServer` without `toolNames`, which makes all current and future tools from that connection available to the Agent.

Federated tool and prompt names always carry the MCP server's name as a prefix, even when the workspace has only one MCP server: for an MCP server `fetch-example`, its tool `fetch` is exposed as `fetch-example_fetch`. Adding or removing other MCP servers does not rename these tools; renaming the server or an upstream tool does. The per-server public routes `/svc/mcp/<workspace>/<server>` are not affected.

::: warning Use the prefixed tool names
Agents, prompts, and clients must reference federated tools by their exact discovered names, such as `fetch-example_fetch`, not by the bare upstream name `fetch`. This includes Agent definitions in GitOps manifests. After changing a reference, verify both discovery and an actual tool call. Do not switch an Agent to all tools to work around a name mismatch.
:::

Tool selection controls which tools kagent presents to that Agent. Do not treat it as an independent network-security boundary: prokube does not currently materialize a separate Agent Gateway authorization policy for each Agent and selected tool. Use workspace separation and narrowly scoped MCP servers when a capability requires stronger isolation.

See [Agents](agents.html) for the UI workflow and [MCP Servers](mcp_servers.html) for deploying and operating tool servers.

## Agent-to-Agent Routes

prokube exposes each kagent Agent over A2A at `/svc/a2a/<workspace>/<agent>`. Callers need an API key scoped to that Agent: a key for another agent gets `403`, and a key from another workspace gets `401`. Conversations started with a key belong to the key's owner.

Labs and other workloads in the same workspace that run with an Istio sidecar can instead use the internal route `http://agentgateway-proxy.agentgateway-system.svc.cluster.local/_platform/a2a/<workspace>/<agent>` with their workload identity. They need no API key, and requests that send an `Authorization` header are refused. Calls from other workspaces or cluster namespaces are denied.

Conversations on the internal route belong to the workload's ServiceAccount. Workloads that use the same ServiceAccount, as Labs and pipeline steps of a workspace normally do, can therefore read each other's A2A conversations with an Agent.

Kubeflow Pipelines starts pipeline steps without a sidecar. To let a step use the internal route, turn the sidecar on for it with the `kfp-kubernetes` package:

```python
from kfp import kubernetes

kubernetes.add_pod_annotation(task, "sidecar.istio.io/inject", "true")
```

Without the sidecar, a step needs an API key and the public route.

The agent's A2A agent card lists the cluster-internal address of the agent; call one of the routes above instead. The [`08-a2a-client` example](https://github.com/prokube/examples/tree/main/kagent/08-a2a-client) sends a `SendStreamingMessage` request this way.

Agents speak A2A 1.0. Use an A2A 1.0 client, or send the header `A2A-Version: 1.0` with each request.

Agents have no built-in way to call another agent. To split work, add another template as a [sub-agent](agents.html#sub-agents); it runs inside the calling agent's session.

## External Clients

Agent Gateway also exposes workspace services to SDKs, automation, CI jobs, and agents outside the platform. Public routes are grouped by service type: `/svc/ai`, `/svc/mcp`, and `/svc/a2a`.

External clients can also call an admin-granted model through `/svc/ai/<workspace>/models/<route-id>/v1/...`. Granted models are not listed as individual services on the API Keys page, so the client needs a Bearer-format key with **All external AI models**, **All AI models**, or **Full workspace access**. Such a key covers every granted model in the workspace. See [API Keys](../platform/api_keys.html#create-a-key).

External access is configured through service-scoped API keys, not on this page. See [API Keys](../platform/api_keys.html) for creating, rotating, and restricting keys and [Agent Gateway](../platform/agent_gateway.html) for the public routing model.

## Observability

Traffic routed through Agent Gateway provides a common collection point for request metrics, logs, and traces:

- Model, MCP server, and memory store pages have a **Traffic** tab with the calls each resource received.
- [Gateway Usage](../platform/gateway_usage.html) shows all calls in the workspace by source and caller, and lists the individual calls of each caller.

Calls to an agent over A2A record the agent and the key owner. Model and tool calls made by agents all leave through the shared egress gateway, so usage views and gateway logs do not show which agent made them.

Administrators can also trace calls to a key or calling workload in the gateway logs. See [Auditing LLM Usage](../admin/operations_runbooks.html#auditing-llm-usage). Direct provider calls that bypass Agent Gateway are not recorded.

For workload logs, Kubernetes events, metrics, and currently available tracing workflows, see [Observability](../platform/observability.html). The underlying agentgateway data plane supports OpenTelemetry-based metrics and tracing integrations.

## Related Pages

- [Agents](agents.html)
- [MCP Servers](mcp_servers.html)
- [LLM Serving](llm_serving.html)
- [Agent Gateway](../platform/agent_gateway.html)
- [API Keys](../platform/api_keys.html)
- [Gateway Usage](../platform/gateway_usage.html)
- [External Models](../admin/external_models.html)
- [Observability](../platform/observability.html)
