# AgentOps Glossary

[Agents](agents.md) and [sandboxes](sandboxes.md) run on kagent and Agent Substrate, which bring their own terms. This page explains them as they are used in prokube.

## Conversations, Sessions, and Sandboxes

These terms are often mixed up:

- A **conversation** is what you see on an agent's **Chat** tab. The UI also calls it a chat.
- Each conversation runs in its own **session**: an isolated environment with its own files and shell, the agent's network settings, and the injected credentials. One conversation, one session. Sessions pause when idle and resume with the next message.
- A **sandbox** is the same kind of environment, created by you on the **Sandboxes** page instead of by an agent. You control it directly, for example over SSH.

Agent Substrate runs sessions and sandboxes alike and calls both **actors**. That is why the **Sandboxes** page also lists agent sessions, marked **Agent session**.

## Terms

| Term | Meaning |
|---|---|
| A2A | The agent-to-agent protocol. Applications call an agent over A2A through [Agent Gateway](agent_gateway.md#agent-to-agent-routes). |
| Actor | Substrate's name for a running session or sandbox. You see it with `kubectl ate`. |
| Agent | What you create and chat with on the **Agents** page. Combines a template, a harness, and network settings. kagent resource: `Agent`. |
| Agent Substrate | The platform layer that runs sessions and sandboxes on the worker pools, pauses and resumes them, and controls their network access. |
| Atespace | Substrate's boundary for actors. Each workspace has one with the same name. Workspace editors are editors of its atespace and can manage every actor in it with `kubectl ate`. |
| Conversation | One chat with an agent. Runs in one session. Removed from your list after seven days without activity. |
| Egress gateway | Substrate's gateway that every session and sandbox uses for outbound traffic. It allows only the configured hosts and adds credentials to requests. |
| Egress policy | The hosts an agent may reach and the credentials added for them. Set in **Network and credentials**. kagent resource: `EgressPolicy`. See [Network and Credentials](network_and_credentials.md). |
| Harness | A named runtime configuration that agents run on, selected in **Runs on**. Every workspace has the harness `default`, which uses the kagent runtime. kagent resource: `Harness`. |
| `kubectl ate` | Substrate's command-line tool for actors, worker pools, and atespaces. |
| Model Configuration | The model an agent uses: provider, model name, endpoint, and API key Secret. kagent resource: `ModelConfig`. |
| Revision | A prepared version of an agent. Saving an agent creates a new revision; a conversation keeps the revision it started on. |
| Runtime | The agent program inside a session: kagent, Claude Code, Codex, or your own image. Chosen through the harness. |
| Sandbox | An isolated environment you create and control on the **Sandboxes** page. See [Sandboxes](sandboxes.md). |
| Session | Where a conversation runs. See [above](#conversations-sessions-and-sandboxes). |
| Sub-agent | Another template that an agent can hand work to. Runs inside the agent's own session. See [Sub-Agents](agents.md#sub-agents). |
| Template | Model, instructions, tools, and sub-agents of an agent. Private to one agent by default, or shared by several. kagent resource: `AgentTemplate`. |
| Turn | One message and the agent's answer to it. |
| Worker pool | The shared nodes that run actors. Agents and sandboxes use separate pools. See [Agent Administration: Capacity](../admin/agents.md#capacity). |

## Related Pages

- [Agents](agents.md)
- [Sandboxes](sandboxes.md)
- [Network and Credentials](network_and_credentials.md)
- [Agent Administration](../admin/agents.md)
