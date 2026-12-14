# Agent Tracing

Agent tracing sends a trace of each conversation turn to OTLP endpoints you choose, such as [MLflow](../mlops/mlflow.html), Langfuse, or Grafana Tempo. A trace shows the agent's model calls, tool calls, timings, and token counts.

Each workspace can have one collector, an OpenTelemetry Collector that forwards traces to its destinations. A harness decides whether the agents on it export traces.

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
3. If the receiver needs headers, click **Add header**. Enter the value as **Text**, or choose **Secret** to read it from a key of a workspace Secret, with an optional **Prefix** such as `Basic ` or `Bearer `. The list shows Secrets created with **K8s Secrets** in the user menu or with **Create Secret** next to the list; see [Send Traces to MLflow](#send-traces-to-mlflow) for a Secret created with `kubectl`.
4. Add more destinations if needed. Every destination receives every trace.
5. Leave **Remove tool arguments and results that ADK records even when prompts are off** on, unless you need those keys (see below).
6. Click **Create collector**.

To start from a manifest instead, click **Or edit YAML manifest directly** at the bottom of the form.

![Create collector dialog with an mlflow destination, an x-mlflow-experiment-id header as text, and an Authorization header read from the Secret mlflow-tracing with the prefix Basic](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agent-tracing/create-collector-mlflow-destination-framed.png)

The kagent runtime records tool arguments and results in `gcp.vertex.agent.tool_call_args` and `gcp.vertex.agent.tool_response`, even on harnesses that don't record prompts and answers. The switch removes these two keys in the collector and nothing else. When a harness records prompts and answers, traces still contain the same content in `gen_ai.tool.call.arguments` and `gen_ai.tool.call.result`. Turn the switch off if an agent with your own image runs the Python ADK with `ADK_CAPTURE_MESSAGE_CONTENT_IN_SPANS=true`, which writes tool arguments only to these keys.

There is no default destination. On create, pkui also creates the egress policy `otel-collector` that lets agents reach the collector. The page shows this policy only while it is missing, with **Create policy** to create it. Don't use the name `otel-collector` for an egress policy of your own: pkui attaches that policy to every agent.

The collector card has **Edit**, **View YAML**, and **Delete**. **Edit** opens the form. **View YAML** shows the `OpenTelemetryCollector`; with **Edit** in that dialog, you change it directly. A collector with settings the form can't show, such as a routing connector, has no **Edit** button on the card; change it in **View YAML**.

**Agents exporting traces** lists the agents on harnesses that export traces, with their harness and whether prompts are recorded. **No access to the collector yet** marks an agent that doesn't reference the egress policy; see [Collector Access](#collector-access).

![Tracing page with a ready collector that sends to an mlflow destination, and one agent exporting traces through the harness kagent-traced](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agent-tracing/tracing-collector-and-exporting-agents-framed.png)

**Delete** removes the collector. Traces already exported stay at their destinations. Harnesses and agents keep their settings, but new traces go nowhere until a collector exists again.

## Export Traces from a Harness

A harness is the runtime an agent runs on, chosen in the agent's **Runs on** card. Trace export is a harness setting, so it applies to every agent on the harness. To export traces from one agent only, give it its own harness with **Export traces** on.

The **Tracing** section is in the harness form. Open it with **Create harness** or **Edit** on the **Harnesses** tab of the **Agents** page, with **Edit** on a harness's page, or with **Create harness** or **Edit harness** in the agent form's **Runs on** card.

- **Export traces**: agents on this harness send traces to the workspace collector.
- **Record prompts and answers**: traces also contain what users and models wrote. Available only while export is on. Without it, traces still show timing, tool calls, and token counts. The kagent runtime records tool arguments and results anyway; the collector removes them unless you turned that off in [Set Up the Collector](#set-up-the-collector).

The section is available for kagent, Claude, and Codex harnesses, not for harnesses with your own image. When you edit a harness, the dialog shows how many agents run on it. Running conversations keep the settings they started with; new ones use the new settings.

![Create harness dialog for a kagent harness with Export traces on and Record prompts and answers off](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/agent-tracing/harness-form-tracing-section-framed.png)

### Collector Access

Agents reach the collector through the egress policy `otel-collector`. pkui adds a reference to it to every agent it creates or changes, whether or not tracing is set up, so the harness alone decides whether an agent exports. The reference grants nothing while the harness doesn't export traces. An agent that already references 16 egress policies, kagent's limit, gets no reference.

Until the collector and its egress policy exist, `kubectl` shows these agents with the condition `EgressPoliciesApplied=False` (`EgressPolicyNotFound`). This is harmless: the agent runs, and pkui shows it as ready.

On the agent's page, the **Runs on** card shows the badges **Exports traces** and **Records prompts** from the harness. While the workspace has no collector, it links to **Monitoring** → **Tracing**. When the harness exports traces but the agent doesn't reference the egress policy, for example because it was created with `kubectl`, the card says that the collector refuses its traces. Changing the agent's harness or network in pkui adds the reference.

## Send Traces to MLflow

This example sends agent traces to the platform's MLflow. For how MLflow receives OTLP traces, see [MLflow: Send Traces](../mlops/mlflow.html#send-traces).

1. In MLflow, create an experiment and note its ID, shown on the experiment page. The MLflow user whose token you use needs **EDIT** or **MANAGE** permission on the experiment. Create the token as in [Create a Personal Access Token](../mlops/mlflow.html#create-a-personal-access-token).
2. Encode the user and token for HTTP Basic authentication:

   ```bash
   echo -n '<mlflow-user>:<mlflow-token>' | base64 | tr -d '\n'
   ```

   Store the output under the key `auth` in a workspace Secret named `mlflow-tracing`, with **K8s Secrets** in the user menu or with `kubectl`. The collector form lists a Secret only with the label `prokube.ai/user-secret=true`, which **K8s Secrets** sets:

   ```bash
   kubectl create secret generic mlflow-tracing -n <workspace> \
     --from-literal=auth="$(echo -n '<mlflow-user>:<mlflow-token>' | base64 | tr -d '\n')"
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

   `https://<your-prokube-domain>/mlflow` is the platform's MLflow URL, the one workloads get in `MLFLOW_TRACKING_URI`; the collector sends traces to `https://<your-prokube-domain>/mlflow/v1/traces`. If the cluster's certificate comes from its own CA, the collector has to trust that CA: set `tls.ca_pem` or `tls.ca_file` on the exporter, see the collector's [TLS settings](https://github.com/open-telemetry/opentelemetry-collector/blob/main/config/configtls/README.md).

4. Turn on **Export traces** in the harness your agents run on.
5. Chat with an agent. The trace appears on the **Traces** tab of the MLflow experiment.

The form writes this destination as the `otlp_http/mlflow` exporter shown in [Collector](#collector).

## Manage Tracing as YAML

All tracing settings are plain Kubernetes resources in the workspace namespace. Apply them with `kubectl` or GitOps; pkui reads them back and shows them the same way.

### Collector

The collector is an `OpenTelemetryCollector` named `otel`. Each destination is an `otlp_http/<name>` exporter in the `traces` pipeline. A header value from a Secret is a `spec.env` entry, referenced in the exporter as `${env:<variable>}`:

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

`transform/adk_tool_content` is the processor behind **Remove tool arguments and results that ADK records even when prompts are off**. To keep those keys, remove it from `processors` and from the pipeline; the form then shows the switch off.

A collector created in pkui also sets resource limits and processors that drop kagent's internal request spans. To keep them, start from **View YAML** of such a collector. Without `spec.image`, the collector runs the OpenTelemetry Operator's default image.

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

The egress gateway replaces the placeholder with the agent's identity token. pkui shows a harness as exporting when `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` has exactly this value.

### Agent

kagent lets only agents reference egress policies, so each agent lists the policy itself. pkui adds it to every agent it writes; for an agent you apply yourself, add it and keep the agent's other entries:

```yaml
spec:
  egressPolicyRefs:
    - name: otel-collector
```

### Route Agents to Different Destinations

The resource attribute `gen_ai.main_agent.name` holds the agent's name on every span. Don't route on `service.name`: it holds the agent's name only on kagent runtime spans, while the native spans of Claude and Codex agents keep their own `service.name`, so those spans, which can contain prompts, would go to the default destination. To send one agent's traces to its own destination, route the `traces` pipeline into a [routing connector](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/connector/routingconnector) and give each destination its own pipeline. The default collector image includes the routing connector. The form can't show such a collector, so edit it with **View YAML**:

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
