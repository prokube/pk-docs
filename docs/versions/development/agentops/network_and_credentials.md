# Network and Credentials for Agents

An agent reaches its model and its connected tools (MCP servers) without further setup. To let it call other HTTP(S) APIs, you allow those hosts on the agent. For an API that needs a key, the egress gateway puts the key into a request header on the way out. The agent, and the code it runs, never see the key.

The same rules apply to commands the agent runs in its shell (see [Agents: Shell and Files](agents.md#shell-and-files)).

The examples [`03-allowed-hosts`](https://github.com/prokube/examples/tree/main/kagent/03-allowed-hosts) and [`04-injected-credentials`](https://github.com/prokube/examples/tree/main/kagent/04-injected-credentials) set this up step by step: an agent that may reach two hosts, and then logs in to an API with a password it never sees.

## Allow Hosts

Set this in the **Network and credentials** card when you create the agent, or later on the agent's **Overview** tab with **Edit**. Enter one host per line:

| Entry | Allows |
|---|---|
| `pypi.org` | HTTPS on port 443 |
| `*.example.com` | HTTPS to one subdomain level, for example `api.example.com`, but not `example.com` |
| `api.example.com:8443` | HTTPS on port 8443 |
| `http://reports.example.com:8080` | Plain HTTP on port 8080 |

Paths, IP addresses, and protocols other than HTTP and HTTPS are not accepted. Redirects to other hosts need their own entry.

Agents run outside the workspace's service mesh, so services in workspaces reject their calls even when the host is allowed. Connect tools as [MCP servers](mcp_servers.md) and self-hosted models through [Agent Gateway](agents.md#self-hosted-models) instead.

## Add a Credential

1. Create a Secret in the workspace and let agents and sandboxes use it, in one of these ways:
   - Under **K8s Secrets** in the user menu, select **Let Agents and sandboxes use this Secret**.
   - In **Network and credentials**, select **Allow use** when you pick a Secret that agents may not use yet.
   - With `kubectl`:

     ```bash
     kubectl create secret generic tickets-api -n <workspace> --from-literal=token=<your-token>
     kubectl label secret tickets-api -n <workspace> prokube.ai/sandbox-credential=true
     ```

2. In **Network and credentials**, click **Add credential** and set **Host** (for example `tickets.example.com`), **Header** (`Authorization`), **Prefix** (`Bearer `, with the trailing space), **Secret**, and **Key**.
3. Let the agent's tool or code send the header with any placeholder, for example `Authorization: Bearer placeholder`. The gateway replaces the value; it does not add a missing header.

![Network and credentials card with three allowed hosts and an Authorization Bearer credential for tickets.example.com from the tickets-api Secret](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agents/create-agent-network-and-credentials-framed.png)

A credential needs an exact host, not a wildcard. The receiving API sees the real key, so add credentials only for hosts you trust. Allowing a Secret applies to every agent and sandbox in the workspace: any workspace editor can configure one of them to send it to a host of their choice.

::: warning HTTPS and the gateway certificate
To insert a header into an HTTPS request, the gateway terminates TLS with its own certificate authority. The kagent, Claude, and Codex runtimes trust it. An [own image](agents.md#own-images) must trust the bundle at `/run/kagent/egress/trust-bundle.pem`, otherwise the request fails with a certificate error.
:::

## Databases and Other Protocols

Only HTTP and HTTPS can be allowed. An agent cannot open a database connection (PostgreSQL, MySQL, and similar) directly. Instead:

- run an MCP server for the database in the workspace, with its own credentials Secret, and connect it to the agent (see [MCP Servers](mcp_servers.md)); or
- put an HTTP API in front of the database and add a credential for it as above.

## Shared Policies

Each agent's settings are stored as a kagent `EgressPolicy` named `<agent>-network`. To share hosts and credentials between several agents, create an egress policy on the **Egress policies** tab of the **Agents** page and attach it under **Shared policies** in the agent's **Network and credentials**. The tab shows which agents use each policy. See the [kagent egress policy reference](https://github.com/kagent-dev/kagent/blob/main/docs/architecture/egress-policies.md).

## Workspace Egress Profiles

An administrator can restrict outbound access for a whole workspace with an [egress profile](../admin/network_policies.md). Agents do not run in the workspace namespace, so the profile does not restrict them: their own network settings apply.

## Related Pages

- [Agents](agents.md)
- [Sandboxes](sandboxes.md)
- [MCP Servers](mcp_servers.md)
- [Network Policies](../admin/network_policies.md)
