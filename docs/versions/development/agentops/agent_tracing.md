# Agent Tracing

Agent tracing sends a trace of each conversation turn to OTLP endpoints you choose, such as [MLflow](../mlops/mlflow.html), Langfuse, or Grafana Tempo. A trace shows the agent's model calls, tool calls, timings, and token counts.

Each workspace can have one collector, an OpenTelemetry Collector that forwards traces to the destinations you configure; there is no default destination. A harness decides whether the agents on it export traces.

::: info Upstream references
- [OpenTelemetry Collector configuration](https://opentelemetry.io/docs/collector/configuration/)
- [OpenTelemetry Operator for Kubernetes](https://opentelemetry.io/docs/platforms/kubernetes/operator/)
- [MLflow Tracing](https://mlflow.org/docs/latest/genai/tracing/)
:::

## Requirements

- The cluster runs the OpenTelemetry Operator. Administrators install it with the prokube extra app `opentelemetry-operator`. Without it, **Monitoring** → **Tracing** and the harness **Tracing** settings are not shown.
- Creating the collector and changing harnesses and agents needs **Edit** [access](../platform/workspaces.html#access-levels) to the workspace.

::: warning Traces contain conversation data
Traces can contain prompts, answers, and tool results. Send them only to destinations you trust, and keep their credentials in [Secrets](../platform/kubernetes.html#kubernetes-secrets). Delivery is best effort: when the collector or a destination is unreachable, the agent still answers and the trace is lost.
:::

## Where Settings Live

| Setting | Where you set it | Resource in the workspace |
|---|---|---|
| Where traces go | **Monitoring** → **Tracing** | `OpenTelemetryCollector` `otel` |
| Which agents export traces | **Tracing** section of the harness | `OTEL_*` variables of the `Harness` |
| Access to the collector | Set automatically on every agent | `EgressPolicy` `otel-collector`, referenced by each `Agent` |

Agents send traces through Agent Gateway, which checks each agent's identity. Agents of other workspaces can't send traces to your collector.

## Set Up the Collector

1. Open **Monitoring** → **Tracing** and click **Create collector**.
2. Click **Add destination** and enter a name and the **OTLP endpoint**, the receiver's base URL. The collector appends `/v1/traces`.
3. If the receiver needs headers, click **Add header**. Enter the value as **Text**, or choose **Secret** to read it from a workspace Secret, with an optional **Prefix** such as `Basic ` or `Bearer `. The list shows Secrets created in the UI; for a Secret created with `kubectl`, see [Send Traces to MLflow](#send-traces-to-mlflow).
4. Add more destinations if needed. Every destination receives every trace.
5. Leave **Remove tool arguments and results that ADK records even when prompts are off** on. It keeps tool arguments and results out of traces from harnesses that don't record prompts and answers.
6. Click **Create collector**.

To start from a manifest instead, click **Or edit YAML manifest directly** at the bottom of the form.

![Create collector dialog with an mlflow destination, an x-mlflow-experiment-id header as text, and an Authorization header read from the Secret mlflow-tracing with the prefix Basic](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agent-tracing/create-collector-mlflow-destination-framed.png)

Creating the collector also creates the egress policy `otel-collector`, which lets agents reach the collector. If the policy goes missing, the page offers **Create policy**. Don't give an egress policy of your own the name `otel-collector`: every agent references it.

To change the collector, use **Edit** on its card, or **View YAML**, then **Edit**, to change the manifest. A collector with settings the form can't show, such as a routing connector, has no **Edit** button; change it in **View YAML**.

**Agents exporting traces** lists the agents on harnesses that export traces. **No access to the collector yet** marks an agent whose traces the collector refuses; see [Collector Access](#collector-access).

![Tracing page with a ready collector that sends to an mlflow destination, and one agent exporting traces through the harness kagent-traced](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agent-tracing/tracing-collector-and-exporting-agents-framed.png)

**Delete** removes the collector. Traces already exported stay at their destinations. Harnesses and agents keep their settings, but new traces are dropped until you create a collector again.

## Export Traces from a Harness

A harness is the runtime an agent runs on, chosen in the agent's **Runs on** card. Trace export is a harness setting, so it applies to every agent on the harness. To export traces from one agent only, give it its own harness with **Export traces** on.

The **Tracing** section is in the harness form, which you open from the **Harnesses** tab of the **Agents** page or from the agent form's **Runs on** card.

- **Export traces**: agents on this harness send traces to the workspace collector.
- **Record prompts and answers**: traces also contain what users and models wrote. Without it, traces still show timings, tool calls, and token counts, but not tool arguments and results, as long as the collector's switch from [Set Up the Collector](#set-up-the-collector) is on.

The section is available for kagent, Claude, and Codex harnesses. A harness with your own image has no **Tracing** section; if the image exports OpenTelemetry traces, set the variables from [Harness](#harness) in its YAML. Running conversations keep the settings they started with; new ones use the new settings.

![Create harness dialog for a kagent harness with Export traces on and Record prompts and answers off](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agent-tracing/harness-form-tracing-section-framed.png)

### Collector Access

Agents reach the collector through the egress policy `otel-collector`. Every agent created or edited in the UI references it, so turning on **Export traces** in the harness is all an agent needs. The reference has no effect while the harness doesn't export traces.

An agent applied with `kubectl` or GitOps has the reference only if its manifest includes it; see [Agent](#agent). Without it, the collector refuses the agent's traces, and the agent's **Runs on** card says so. Changing the agent's harness or network in the UI adds the reference.

Until the collector exists, `kubectl` shows agents with the condition `EgressPoliciesApplied=False`. The agents still run normally.

## Send Traces to MLflow

This example sends agent traces to the platform's MLflow. For how MLflow receives OTLP traces, see [MLflow: Send Traces](../mlops/mlflow.html#send-traces).

1. In MLflow, create an experiment and note its ID, shown on the experiment page. The MLflow user whose token you use needs **EDIT** or **MANAGE** permission on the experiment. Create the token as in [Create a Personal Access Token](../mlops/mlflow.html#create-a-personal-access-token).
2. Encode the user and token for HTTP Basic authentication. Paste the token when asked; it isn't shown or kept in the shell history:

   ```bash
   read -rs TOKEN && AUTH=$(printf '%s:%s' '<mlflow-user>' "$TOKEN" | base64 | tr -d '\n'); unset TOKEN
   ```

   Store `$AUTH` under the key `auth` in a workspace Secret named `mlflow-tracing`. The collector form lists only Secrets with the label `prokube.ai/user-secret=true`. **K8s Secrets** in the user menu sets it for you; with `kubectl`, add it yourself:

   ```bash
   kubectl create secret generic mlflow-tracing -n <workspace> --from-literal=auth="$AUTH"
   kubectl label secret mlflow-tracing -n <workspace> prokube.ai/user-secret=true
   ```

   Users who can read Secrets in the workspace can use this token. In shared workspaces, use an MLflow service-account token instead of a personal one.

3. On **Monitoring** → **Tracing**, click **Create collector**, or **Edit** to add the destination to an existing collector:

   | Field | Value |
   |---|---|
   | Name | `mlflow` |
   | **OTLP endpoint** | `https://<your-prokube-domain>/mlflow` |
   | Header `x-mlflow-experiment-id` | **Text**: the experiment ID |
   | Header `Authorization` | **Secret** `mlflow-tracing`, key `auth`, **Prefix** `Basic ` |

   The endpoint is the platform's MLflow URL, the same as `MLFLOW_TRACKING_URI` in workloads. If the cluster's certificate comes from a private CA, the collector must trust that CA: set `tls.ca_pem` or `tls.ca_file` on the exporter (see the collector's [TLS settings](https://github.com/open-telemetry/opentelemetry-collector/blob/main/config/configtls/README.md)).

4. Turn on **Export traces** in the harness your agents run on.
5. Chat with an agent. Each answer appears as one trace on the **Traces** tab of the MLflow experiment: an `invoke_agent` span for the agent, with its model calls (`generate_content`) and tool calls (`execute_tool`) below it.

The form writes this destination as the `otlp_http/mlflow` exporter shown in [Collector](#collector).

## Manage Tracing as YAML

All tracing settings are Kubernetes resources in the workspace namespace. You can apply them with `kubectl` or GitOps; the UI shows them like resources created there. The [`09-tracing` example](https://github.com/prokube/examples/tree/main/kagent/09-tracing) applies all of them for one agent and sends its traces to MLflow.

### Collector

The collector is an `OpenTelemetryCollector` named `otel`. Each destination is an `otlp_http/<name>` exporter in the `traces` pipeline. A header value from a Secret is a `spec.env` entry, referenced in the exporter as `${env:<variable>}`.

The manifest below shows only these parts. Don't apply it as it is: a collector created in the UI also limits its memory, makes the agent's span the root of each trace, drops kagent's internal request spans, and removes token usage that kagent records twice. Without these processors, the backend counts model calls and tokens twice. Start from **View YAML** of a collector created in the UI, or from the example's [`collector.yaml`](https://github.com/prokube/examples/blob/main/kagent/09-tracing/collector.yaml).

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

`transform/adk_tool_content` is the processor behind **Remove tool arguments and results that ADK records even when prompts are off**. It deletes `gcp.vertex.agent.tool_call_args` and `gcp.vertex.agent.tool_response`, where the kagent runtime records tool content even when the harness doesn't record prompts and answers. Harnesses that do record them also write this content to `gen_ai.tool.call.arguments` and `gen_ai.tool.call.result`, which the processor keeps. Remove it from `processors` and the pipeline only if an agent with your own image runs the Python ADK with `ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS=true`, which writes tool arguments only to the deleted keys.

Without `spec.image`, the collector runs the OpenTelemetry Operator's default image.

### Egress Policy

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

Each agent references the egress policy itself. The UI adds the reference to every agent it writes; for an agent you apply yourself, add it next to the agent's other entries:

```yaml
spec:
  egressPolicyRefs:
    - name: otel-collector
```

### Route Agents to Different Destinations

To send one agent's traces to its own destination, route the `traces` pipeline into a [routing connector](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/connector/routingconnector) and give each destination its own pipeline. Route on the resource attribute `gen_ai.main_agent.name`, which holds the agent's name on every span. Don't use `service.name`: Claude and Codex agents set their own, so their spans, including any prompts, would go to the default destination.

The default collector image includes the routing connector. The form can't show such a collector, so edit it with **View YAML**:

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

## Behavior and Limits

- The collector runs in the workspace namespace, so the workspace's [egress profile](../admin/network_policies.html) applies to destinations outside the cluster.
- Agents reach the collector only through Agent Gateway. prokube rejects collectors that set `spec.httpRoute` or `spec.ingress`, because these would publish the collector on the platform's shared gateway or ingress.
- The collector reads header values from Secrets when it starts. After you change such a Secret, restart it with `kubectl rollout restart deployment/otel-collector -n <workspace>`.

## Related Pages

- [Agents](agents.html)
- [MLflow](../mlops/mlflow.html)
- [Agent Gateway](agent_gateway.html)
- [Kubernetes Resources](../platform/kubernetes.html)
- [Network Policies](../admin/network_policies.html)
- [Observability](../platform/observability.html)
