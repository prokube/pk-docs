# Agent Tracing

Agent tracing records what an agent did for each answer: which models and tools it called, how long each step took, and how many tokens it used. You look at these traces in the platform's [MLflow](../mlops/mlflow.html) or in another backend that receives OpenTelemetry (OTLP) traces, such as Langfuse or Grafana Tempo.

Setting it up comes down to two decisions:

- **Where traces go.** Each workspace has one collector, which you create under **Monitoring** → **Tracing**. It forwards every trace to the destinations you add, for example an MLflow experiment.
- **Which agents send them.** Trace export is a setting of the harness, the runtime an agent runs on. It applies to every agent on that harness. To trace a single agent, give it its own harness.

::: info Upstream references
- [MLflow Tracing](https://mlflow.org/docs/latest/genai/tracing/)
- [OpenTelemetry Collector configuration](https://opentelemetry.io/docs/collector/configuration/)
- [OpenTelemetry Operator for Kubernetes](https://opentelemetry.io/docs/platforms/kubernetes/operator/)
:::

## Requirements

- The cluster runs the OpenTelemetry Operator. Administrators install it with the prokube extra app `opentelemetry-operator`. Without it, **Monitoring** → **Tracing** and the harness **Tracing** settings are not shown.
- Setting up tracing needs **Edit** [access](../platform/workspaces.html#access-levels) to the workspace.

::: warning Traces contain conversation data
Depending on the harness settings, traces contain prompts, answers, and tool results (see [What Traces Contain](#what-traces-contain)). Send them only to destinations you trust, and keep their credentials in [Secrets](../platform/kubernetes.html#kubernetes-secrets).
:::

## Send Traces to MLflow

This walkthrough sends the traces of your agents to an experiment in the platform's MLflow. The [`09-tracing` example](https://github.com/prokube/examples/tree/main/kagent/09-tracing) sets up the same with `kubectl`.

1. **Create an experiment and a token.** In MLflow, create an experiment for the traces and note its ID, shown on the experiment page. Create a token as in [Create a Personal Access Token](../mlops/mlflow.html#create-a-personal-access-token). Its user needs **EDIT** or **MANAGE** permission on the experiment.

   Everyone who can read Secrets in the workspace can use this token. In a shared workspace, use an MLflow service-account token instead of your personal one.

2. **Store the token in a Secret.** The collector logs in to MLflow with HTTP Basic authentication. Encode your MLflow user name and the token; paste the token when asked, so it doesn't end up in your shell history:

   ```bash
   read -rs TOKEN && AUTH=$(printf '%s:%s' '<mlflow-user>' "$TOKEN" | base64 | tr -d '\n'); unset TOKEN
   ```

   Store the value of `$AUTH` under the key `auth` in a workspace Secret named `mlflow-tracing`, either with **K8s Secrets** in the user menu or with `kubectl`:

   ```bash
   kubectl create secret generic mlflow-tracing -n <workspace> --from-literal=auth="$AUTH"
   kubectl label secret mlflow-tracing -n <workspace> prokube.ai/user-secret=true
   ```

   The label makes the Secret selectable in the collector form. **K8s Secrets** sets it for you.

3. **Create the collector.** Open **Monitoring** → **Tracing** and click **Create collector**. If the workspace already has one, click **Edit** on it instead. Click **Add destination** and fill it in:

   | Field | Value |
   |---|---|
   | Name | `mlflow` |
   | **OTLP endpoint** | `https://<your-prokube-domain>/mlflow`, the same URL as `MLFLOW_TRACKING_URI` in workloads |
   | Header `x-mlflow-experiment-id` | **Text**: the experiment ID |
   | Header `Authorization` | **Secret** `mlflow-tracing`, key `auth`, **Prefix** `Basic ` (with the trailing space) |

   Leave the other settings as they are, and click **Create collector**.

   ![Create collector dialog with an mlflow destination, an x-mlflow-experiment-id header as text, and an Authorization header read from the Secret mlflow-tracing with the prefix Basic](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agent-tracing/create-collector-mlflow-destination-framed.png)

4. **Turn on export in the harness.** On the **Agents** page, open the **Harnesses** tab, edit the harness your agents run on, and turn on **Export traces**. Agents run on `default` unless you chose another harness, so turning it on there traces all of them. Leave **Record prompts and answers** off unless you need to see the conversation itself in MLflow.

5. **Check the result.** Open an agent's **Chat** tab, click **New session**, and send a message. Conversations that were already running keep the settings they started with. The answer appears as one trace on the **Traces** tab of the MLflow experiment: an `invoke_agent` span for the agent, with its model calls (`generate_content`) and tool calls (`execute_tool`) below it.

If no trace appears, see [Troubleshooting](#troubleshooting). For how MLflow receives OTLP traces from your own code, see [MLflow: Send Traces](../mlops/mlflow.html#send-traces).

## What Traces Contain

What a trace records depends on the harness settings. With the collector's default settings:

| Harness setting | The trace contains |
|---|---|
| **Export traces** | Model and tool calls with their timings and token counts, but no prompts, answers, tool arguments, or tool results |
| **Export traces** and **Record prompts and answers** | Also what users and models wrote, and the arguments and results of tool calls |

The collector's default matters for the first row. The kagent runtime writes tool arguments and results into its traces even when the harness doesn't record prompts and answers. The collector removes them with the switch **Remove tool arguments and results that ADK records even when prompts are off**, which is on by default. Leave it on. Turn it off only if an agent with your own image runs the Python ADK with `ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS=true` and you want its tool arguments in the traces.

## Choose Which Agents Export

Every agent on a harness with **Export traces** sends traces. Change the setting in the harness's **Tracing** section: on the **Harnesses** tab of the **Agents** page, or with **Create harness** or **Edit harness** in the agent form's **Runs on** card.

To trace only some agents, create a harness with **Export traces** on and select it in the **Runs on** card of those agents. The other agents stay on a harness without export.

![Create harness dialog for a kagent harness with Export traces on and Record prompts and answers off](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agent-tracing/harness-form-tracing-section-framed.png)

The agent's **Runs on** card shows **Exports traces** and **Records prompts** when its harness does. A change to the harness applies to new conversations only.

The **Tracing** section is available for kagent, Claude, and Codex harnesses. A harness with your own image has none: if the image exports OpenTelemetry traces, set the variables from [Harness](#harness) in its YAML.

Agents created or edited in the UI can reach the collector without further setup. An agent you apply with `kubectl` or GitOps needs one more line in its manifest; see [Agent](#agent).

## Manage the Collector

**Monitoring** → **Tracing** shows the workspace's collector and its destinations, and lists the **Agents exporting traces** with their harness.

![Tracing page with a ready collector that sends to an mlflow destination, and one agent exporting traces through the harness kagent-traced](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agent-tracing/tracing-collector-and-exporting-agents-framed.png)

### Add Other Destinations

Langfuse, Grafana Tempo, and other backends that accept OTLP over HTTP are added the same way as MLflow: click **Edit** on the collector, then **Add destination**.

- **OTLP endpoint**: the backend's base URL for OTLP. The collector appends `/v1/traces`.
- Headers: click **Add header** for each header the backend requires. Enter the value as **Text**, or choose **Secret** for credentials, with an optional **Prefix** such as `Basic ` or `Bearer `. The form lists only Secrets with the label `prokube.ai/user-secret=true`.

Every destination receives every trace. To send some agents' traces to a different destination, see [Route Agents to Different Destinations](#route-agents-to-different-destinations).

### Edit or Delete the Collector

- **Edit** opens the form. A collector with settings the form can't show, such as routing, has no **Edit**; change it with **View YAML**, then **Edit**.
- **Delete** removes the collector. Traces already exported stay at their destinations. Harnesses keep their settings, but their agents' traces are dropped until you create a collector again.

To write the collector as a manifest from the start, click **Or edit YAML manifest directly** at the bottom of the create form.

Creating the collector also creates the egress policy `otel-collector`, which agents use to reach it. Don't give an egress policy of your own that name: every agent references it.

## Manage Tracing as YAML

All tracing settings are Kubernetes resources in the workspace namespace. You can apply them with `kubectl` or GitOps, and the UI shows them like resources created there. The [`09-tracing` example](https://github.com/prokube/examples/tree/main/kagent/09-tracing) applies all of them for one agent and sends its traces to MLflow.

### Collector

The collector is an `OpenTelemetryCollector` named `otel`. Each destination is an `otlp_http/<name>` exporter in the `traces` pipeline. A header value from a Secret is a `spec.env` entry, referenced in the exporter as `${env:<variable>}`.

The manifest below shows only these parts, with the MLflow destination from [Send Traces to MLflow](#send-traces-to-mlflow). Don't apply it as it is: a collector created in the UI also limits its memory, makes the agent's span the root of each trace, drops kagent's internal request spans, and removes token usage that kagent records twice. Without these processors, the backend counts model calls and tokens twice. Start from **View YAML** of a collector created in the UI, or from the example's [`collector.yaml`](https://github.com/prokube/examples/blob/main/kagent/09-tracing/collector.yaml).

```yaml
apiVersion: opentelemetry.io/v1beta1
kind: OpenTelemetryCollector
metadata:
  name: otel
  namespace: <workspace>
spec:
  mode: deployment
  env:
    - name: TRACE_MLFLOW__AUTHORIZATION
      valueFrom:
        secretKeyRef:
          name: mlflow-tracing
          key: auth
  config:
    receivers:
      otlp:
        protocols:
          http:
            endpoint: 0.0.0.0:4318
    processors:
      transform/adk_tool_content:
        error_mode: ignore
        trace_statements:
          - context: span
            statements:
              - delete_matching_keys(span.attributes, "^gcp\\.vertex\\.agent\\.(tool_call_args|tool_response)$")
      batch: {}
    exporters:
      otlp_http/mlflow:
        endpoint: https://<your-prokube-domain>/mlflow
        headers:
          x-mlflow-experiment-id: "<experiment-id>"
          Authorization: Basic ${env:TRACE_MLFLOW__AUTHORIZATION}
    service:
      pipelines:
        traces:
          receivers: [otlp]
          processors: [transform/adk_tool_content, batch]
          exporters: [otlp_http/mlflow]
```

`transform/adk_tool_content` is the form's **Remove tool arguments and results that ADK records even when prompts are off** switch; see [What Traces Contain](#what-traces-contain). Without `spec.image`, the collector runs the OpenTelemetry Operator's default image.

### Egress Policy

Agents reach the collector through Agent Gateway with this policy, which authenticates each agent with its own identity token:

```yaml
apiVersion: api.kagent.dev/v1alpha3
kind: EgressPolicy
metadata:
  name: otel-collector
  namespace: <workspace>
spec:
  destinations:
    - origin: http://otel-collector.agentgateway-system.svc.cluster.local
      authentication:
        header: Authorization
        prefix: "Bearer "
        actorJwt:
          audiences: [otel-collector]
```

### Harness

A harness exports traces with these variables in `spec.env`:

```yaml
spec:
  env:
    - name: OTEL_EXPORTER_OTLP_TRACES_ENDPOINT
      value: http://otel-collector.agentgateway-system.svc.cluster.local/<workspace>/v1/traces
    - name: OTEL_EXPORTER_OTLP_TRACES_PROTOCOL
      value: http/protobuf
    - name: OTEL_EXPORTER_OTLP_TRACES_HEADERS
      value: Authorization=placeholder
    - name: OTEL_PROPAGATORS
      value: none         # the agent's span starts the trace
    - name: OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT
      value: NO_CONTENT   # SPAN_ONLY records prompts and answers
```

The egress gateway replaces the placeholder with the agent's identity token. The harness form shows **Export traces** on only when `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` has exactly this value.

### Agent

Each agent references the egress policy itself. The UI adds the reference to every agent it writes. For an agent you apply yourself, add it next to the agent's other entries; without it, the collector refuses the agent's traces:

```yaml
spec:
  egressPolicyRefs:
    - name: otel-collector
```

### Route Agents to Different Destinations

To send one agent's traces to its own destination, route the `traces` pipeline into a [routing connector](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/connector/routingconnector) and give each destination its own pipeline. The default collector image includes the routing connector. The form can't show such a collector, so edit it with **View YAML**.

Route on the resource attribute `gen_ai.main_agent.name`, which holds the agent's name on every span. Don't use `service.name`: Claude and Codex agents set their own, so their spans, including any prompts, would go to the default destination.

```yaml
spec:
  config:
    connectors:
      routing:
        default_pipelines: [traces/mlflow]
        table:
          - context: resource
            condition: attributes["gen_ai.main_agent.name"] == "support-bot"
            pipelines: [traces/langfuse]
    service:
      pipelines:
        traces:
          receivers: [otlp]
          processors: [transform/adk_tool_content, batch]
          exporters: [routing]
        traces/mlflow:
          receivers: [routing]
          exporters: [otlp_http/mlflow]
        traces/langfuse:
          receivers: [routing]
          exporters: [otlp_http/langfuse]
```

## Security and Operations

- Delivery is best effort. When the collector or a destination is unreachable, the agent still answers, and the trace is lost.
- Only agents of the workspace can send traces to its collector. They reach it through Agent Gateway, which checks each agent's identity.
- prokube rejects collectors that set `spec.httpRoute` or `spec.ingress`, because these would publish the collector on the platform's shared gateway or ingress.
- The collector runs in the workspace namespace, so the workspace's [egress profile](../admin/network_policies.html) applies to destinations outside the cluster.
- The collector reads header values from Secrets when it starts. After you change such a Secret, restart it with `kubectl rollout restart deployment/otel-collector -n <workspace>`.

## Troubleshooting

### No Traces Arrive

Check these in order:

1. **The agent's harness exports.** The agent's **Runs on** card shows **Exports traces**. If the card also says the workspace has no collector yet, create one.
2. **The conversation is new.** Running conversations keep the settings they started with. Click **New session** and try again.
3. **The agent can reach the collector.** If the **Runs on** card says the collector refuses the agent's traces, or **Monitoring** → **Tracing** marks the agent **No access to the collector yet**, the agent lacks the reference to the egress policy, usually because it was applied with `kubectl`. Add the reference as in [Agent](#agent), or change the agent's harness or network in the UI, which adds it. If the page offers **Create policy**, the egress policy itself is missing; click it.
4. **The destination accepts the traces.** Check the collector's log for export errors:

   ```bash
   kubectl logs deployment/otel-collector -n <workspace>
   ```

   Common causes are a wrong endpoint or header, a token without permission on the experiment, and a Secret changed after the collector started (see [Security and Operations](#security-and-operations)). If the cluster's certificate comes from a private CA, the collector must trust that CA: set `tls.ca_pem` or `tls.ca_file` on the exporter, see the collector's [TLS settings](https://github.com/open-telemetry/opentelemetry-collector/blob/main/config/configtls/README.md).

### Agents Show `EgressPoliciesApplied=False`

Until the workspace has a collector, `kubectl` shows its agents with the condition `EgressPoliciesApplied=False`, because the egress policy they reference doesn't exist yet. The agents run normally. Creating the collector also creates the policy.

## Related Pages

- [Agents](agents.html)
- [MLflow](../mlops/mlflow.html)
- [Agent Gateway](agent_gateway.html)
- [Kubernetes Resources](../platform/kubernetes.html)
- [Network Policies](../admin/network_policies.html)
- [Observability](../platform/observability.html)
