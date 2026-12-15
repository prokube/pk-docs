# Agent Administration

[Agents](../agentops/agents.md) run on kagent and share the [Agent Substrate](sandboxes.md) installation with sandboxes. Administrators decide how much capacity agents get. For the terms used on this page, see the [AgentOps Glossary](../agentops/glossary.md).

## Requirements

- Agent Substrate and snapshot storage, set up as in [Sandbox Administration](sandboxes.md). Agents don't need the sandbox components (`pk-sandbox`).
- The Percona PostgreSQL operator. kagent stores sessions and tasks in its own database cluster `kagent-postgres`.
- Optional: the OpenTelemetry Operator, the extra app `opentelemetry-operator`, for [Agent Tracing](../agentops/agent_tracing.md).

## Components

| Namespace | What runs there |
|---|---|
| `kagent` | kagent controller and its PostgreSQL database |
| `ate-workers` | Worker pods that host agent sessions and sandboxes |
| Workspace | Agents and their resources; optionally the workspace's trace collector |

Each conversation is an actor in the workspace's atespace, next to the workspace's sandboxes. Inspect it with `kubectl ate` as described in [Sandbox Administration](sandboxes.md#use-kubectl-ate).

## Workspaces

Every workspace can run agents; there is nothing to enable. Agents cannot be turned off for a single workspace: the only switch is the kagent component of the whole installation.

## Capacity

Agents run on the worker pool `ate-workers/agents`, separate from the sandboxes' pool `default`, so busy agents and busy sandboxes cannot starve each other. Each agent turn that is running takes 0.5 CPU and 1 GiB from a worker's budget; idle sessions are suspended to snapshots and use no worker. By default the pool has two workers of 4 CPU and 4 GiB, so eight turns run at once.

When the pool is full, a new turn waits until a worker has room. The user sees a slow answer, not a message. Nothing limits how many turns one user or workspace runs at once.

kagent `Harness` and `SandboxTemplate` resources in workspaces must use this pool. prokube rejects any other pool when one is created or changed, also through `kubectl`; an agent whose harness names another pool does not start.

The pool is defined in `paas/kagent/workers/agent-pool.yaml`. To change it, edit the file in the deployment's GitOps branch, commit, push, and sync the Argo CD Application `kagent-controller`. Agent workers otherwise behave like sandbox workers; see [Sandbox Administration: Capacity](sandboxes.md#capacity).

## Agent Images

Substrate pulls the images of harnesses and kagent sandbox templates itself, so Kubernetes pull secrets don't apply, and a workspace can't bring its own registry login. Substrate sends the platform's registry login only for images under `europe-west3-docker.pkg.dev/prokube/releases/`. Every other image must allow anonymous pulls.

To allow images from a private registry, add the registry host or an image path prefix to the images Substrate sends a login for (`matchImages` in `paas/substrate/update/values-substrate.yaml`), and give Substrate the registry's login. Substrate can't tell which workspace pulls an image, so every workspace can then pull everything under that prefix. Add only registries or prefixes that all workspaces may read. `atelet` reads the login when it starts; after a change, run `kubectl rollout restart -n ate-system ds/atelet`.

## Security Model

- **Configuration** is Kubernetes RBAC: workspace editors create agents and their resources in their namespace; readers see them.
- **Conversations** belong to the user who started them, or to the owner of the API key that started them. Only that user sees them in prokube. Workspace editors are editors of the workspace's atespace, because sandboxes need that role, so an editor with `kubectl ate` can copy another member's conversation, with its memory and files. Conversations are private from other workspace members only in prokube's UI and API.
- **Conversations are kept in kagent's database.** Deleting a conversation, or its expiry after seven days without activity, removes its actor, but kagent keeps the conversation's messages in its PostgreSQL database. Deleting an agent leaves its conversations as they are.
- **Every agent has a shell.** The kagent runtime gives each agent kagent's built-in `bash` and file tools; Codex, Claude, and own images bring their own shell. The built-in tools are enabled for the whole installation (`config.runtimeDefaults.builtinTools` of the kagent controller).
- **Code in a session cannot act as another user.** Only pkui and Agent Gateway call the kagent controller on behalf of users, after checking the user's workspace role or API key. A session reaches the controller only with a token for its own agent and conversation.
- **Egress profiles do not apply to agents.** Agent sessions run in `ate-workers`, not in the workspace namespace, so a workspace's [egress profile](network_policies.md) does not restrict them. Their own network settings apply, see [Network and Credentials](../agentops/network_and_credentials.md).
- **Network settings limit the agent, not workspace members.** Any workspace editor can change an agent's network settings, and can change the network rules of a running conversation with `kubectl ate` without changing the agent. Allowed credential Secrets can be sent to any host an editor names.
- **Usage is not attributed to agents.** All agents' model and tool calls leave through the shared egress gateway, so [Gateway Usage](../platform/gateway_usage.html) and the gateway logs do not show which agent made them.

## Known Issues

kagent 1.0.2 has two known issues:

- **A running answer is lost when its worker is replaced**, for example during an upgrade, a pool change, or a node failure. The conversation still shows as ready; the user's next message gets an error that asks them to start a new conversation. Paused conversations are not affected.
- **On a fresh installation the kagent controller restarts** until its PostgreSQL database accepts logins. It then runs normally.

## Related Pages

- [Agents](../agentops/agents.md)
- [Sandbox Administration](sandboxes.md)
- [External Models](external_models.md)
- [Network Policies](network_policies.md)
