# Operations Runbooks

This page collects operational procedures that are useful for administrators running prokube deployments. Treat these as runbooks, not as normal user workflows.

Run these procedures only when you understand the deployment topology, GitOps setup, and backup state. Several steps are destructive if applied to the wrong namespace, tenant, or cluster.

## Find a Runbook

| Operational area | Tasks |
| --- | --- |
| Object storage | [SeaweedFS administration](object_storage.md), [upload 413 errors](#large-uploads-and-413-errors) |
| MinIO storage | [Bucket policies](#buckets-and-policies), [lifecycle rules](#lifecycle-rules) |
| MinIO maintenance | [TLS certificates](#minio-tls-certificates), [tenant resize or storage migration](#tenant-resize-or-storageclass-migration) |
| Identity and login | [Keycloak bootstrap](#keycloak-bootstrap-and-advanced-iam), [login 502 errors](#login-502-from-large-response-headers) |
| Cluster certificates | [MicroK8s certificate maintenance](#microk8s-certificate-maintenance) |
| Workspace defaults | [Global registry credentials](#global-registry-credentials), [resource quotas](#workspace-resource-quotas) |
| Metrics and logs | [Grafana dashboards](#grafana), [Prometheus queries](#prometheus), [Loki log search](#loki), [LLM usage audit](#auditing-llm-usage), [API key request limits](#api-key-request-limits) |
| Alerts and workload failures | [Alert routing](#alertmanager), [KServe and Knative alerts](#kserve-and-knative-service-alerts), [Katib controller OOM](#katib-suggestion-controller-oom) |

## Object Storage

Credentials, buckets, quotas, lifecycle rules, volume sizing, backup, and troubleshooting for SeaweedFS are on [Object Storage](object_storage.md). User-facing file operations happen through [File Storage](../platform/file_storage.md).

### Large Uploads and 413 Errors

Browser uploads fail with `413 Request Entity Too Large` when a component on the request path enforces a body-size limit that is lower than the object size.

The prokube front door is Envoy Gateway (`main-gateway` in the `envoy-gateway-system` namespace). The base platform configuration sets no request-buffer or body-size policy on it. If uploads still fail with `413`, find the component that returns it: check the Envoy proxy logs first, then the backend application.

```bash
kubectl logs -n envoy-gateway-system \
  -l gateway.envoyproxy.io/owning-gateway-name=main-gateway --tail=200
```

Prefer S3 clients such as `rclone` or SDKs for large files; they upload large objects in parts. If a deployment needs an explicit request-buffer limit, configure it on the route with an Envoy Gateway [`BackendTrafficPolicy`](https://gateway.envoyproxy.io/docs/api/extension_types/#backendtrafficpolicy) through the deployment's GitOps repository.

## MinIO Administration

These runbooks apply to clusters that run MinIO. From prokube 1.11, new clusters use SeaweedFS; existing clusters keep MinIO until an administrator moves them, see [Upgrading to prokube 1.11](upgrading.md#upgrading-to-prokube-1-11).

For MinIO concepts and API details, use the upstream [MinIO documentation](https://docs.min.io/community/minio-object-store/). In prokube, user-facing file operations normally happen through the [File Storage](../platform/file_storage.md) page. Use the MinIO Console for administration tasks that the prokube UI does not expose.

The MinIO Console is commonly exposed under:

```text
https://<your-prokube-domain>/minio/
```

Sign in through SSO. Administrative actions require the relevant platform and MinIO permissions, commonly through `pk-admin` and MinIO policy mappings.

### Buckets and Policies

Use buckets with descriptive names and sensible quotas. Quotas and lifecycle rules make recovery easier when a tenant approaches its storage limit.

To grant access to a bucket:

1. Create a MinIO policy that grants only the required bucket and object actions.
2. Bind access through the identity setup used by the deployment.
3. Prefer group-based access for teams instead of one-off user assignments.

Example MinIO policy for read/write access to one bucket:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "BucketAccess",
      "Effect": "Allow",
      "Action": [
        "s3:GetBucketLocation",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::example-bucket"
      ]
    },
    {
      "Sid": "ObjectAccess",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject"
      ],
      "Resource": [
        "arn:aws:s3:::example-bucket/*"
      ]
    }
  ]
}
```

Changing MinIO policies can affect notebooks, pipelines, model serving, and external S3 clients. Verify affected workspaces after a policy change.

### Lifecycle Rules

MinIO lifecycle rules can expire old objects automatically. They are useful for intermediate artifacts, old pipeline outputs, temporary exports, and other data with a known retention period.

Configure lifecycle rules per bucket in the MinIO Console or with an S3-compatible administration client. Do not apply expiration rules to buckets that contain records, models, or audit-relevant artifacts unless the retention policy explicitly permits deletion.

Typical workflow:

1. Identify buckets that contain disposable artifacts.
2. Define the retention period with the data owner.
3. Add an expiration lifecycle rule for the relevant prefix or bucket.
4. Monitor object count and bucket size after the first expiration cycle.

### MinIO TLS Certificates

MinIO Operator and tenant TLS certificates are deployment-specific and may be managed by cert-manager, the MinIO Operator, or static Kubernetes Secrets. Before renewing certificates, identify the actual trust chain and secret names in the target cluster.

Useful inspection commands:

```bash
kubectl get secrets -A | grep -i minio
kubectl get tenant -n minio -o yaml
kubectl get pods -n minio
```

If MinIO pods report TLS or certificate expiration errors, plan a maintenance window, confirm backups, renew the certificates through the deployment's certificate authority or GitOps process, and restart only the affected operator or tenant pods after the new secrets are in place. Do not delete TLS secrets in a running production tenant unless the installed MinIO Operator documentation and deployment runbook explicitly require that recovery path.

### Tenant Resize or StorageClass Migration

Resizing or migrating the MinIO tenant is a maintenance operation. Take a backup first and schedule downtime. Many tenant volumes use `ReadWriteOnce`, so the tenant must be stopped before mounting the data into a migration pod.

Before starting:

- confirm whether the current StorageClass supports online expansion;
- confirm whether GitOps reconciles the MinIO tenant manifests;
- record the current tenant, StatefulSet, PVC, PV, and StorageClass names;
- verify that you can restore from backup;
- stop writes to MinIO during migration.

Useful inspection commands:

```bash
kubectl get tenant -n minio
kubectl get statefulset,pvc,pv -n minio
kubectl get pvc 0-defaulttenant-ss-0-0 -n minio -o jsonpath='{.spec.storageClassName}{"\n"}'
```

For a StorageClass migration using an intermediate PVC:

1. Scale the tenant StatefulSet down to zero.

```bash
kubectl scale statefulset defaulttenant-ss-0 -n minio --replicas=0
```

2. Create an intermediate PVC with the target StorageClass and a temporary migrator pod that mounts the old and new PVCs.

```bash
export STORAGE_CLASS="<target-storage-class>"

kubectl apply -f - <<EOF
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: tenant-migrate-pvc
  namespace: minio
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 200Gi
  storageClassName: ${STORAGE_CLASS}
---
apiVersion: v1
kind: Pod
metadata:
  name: data-migrator
  namespace: minio
spec:
  containers:
    - name: migrator
      image: alpine
      command: ["/bin/sh", "-c", "sleep 3600"]
      volumeMounts:
        - name: old
          mountPath: /mnt/old
        - name: new
          mountPath: /mnt/new
  volumes:
    - name: old
      persistentVolumeClaim:
        claimName: 0-defaulttenant-ss-0-0
    - name: new
      persistentVolumeClaim:
        claimName: tenant-migrate-pvc
EOF
```

3. Copy and verify the data inside the migrator pod.

```bash
kubectl exec -it data-migrator -n minio -- /bin/sh
cp -a /mnt/old/. /mnt/new/
find /mnt/old -type f | wc -l
find /mnt/new -type f | wc -l
du -sh /mnt/old /mnt/new
```

For critical migrations, compare checksums before deleting the old volume. This can take a long time on large tenants.

4. Update the tenant manifest to use the target StorageClass, if the new tenant PVC should not use the cluster default.

```yaml
spec:
  pools:
    - volumeClaimTemplate:
        spec:
          storageClassName: <target-storage-class>
```

5. Recreate the tenant through the deployment's normal mechanism. In GitOps-managed deployments, pause or adjust reconciliation before deleting resources, then re-enable it after the manifest is updated. In manually managed deployments, reapply the MinIO tenant kustomization used by the installation.

6. Scale the recreated tenant down, copy data from the intermediate PVC into the new tenant PVC with a second migrator pod, verify counts and sizes, then scale the tenant back up.

7. Confirm that the MinIO Console opens, buckets are listed, and representative objects can be read before deleting the intermediate PVC.

This runbook intentionally avoids hard-coding repository-relative apply paths. Use the path and branch that are authoritative for the deployed cluster.

## Keycloak Bootstrap and Advanced IAM

Normal user, workspace, and group management should happen through [User Management](user_management.md). Use the Keycloak admin console only for bootstrap, external identity-provider setup, authentication-flow changes, or other advanced IAM tasks.

The Keycloak admin console is commonly exposed under:

```text
https://<your-prokube-domain>/auth
```

Use trusted TLS and an administrator account protected by your organization's required controls.

On fresh installations, the bootstrap admin password is stored in the `iam` namespace:

```bash
kubectl get secret keycloak-secrets -n iam \
  -o jsonpath='{.data.keycloak_admin_password}' \
  | base64 --decode
echo
```

After first login:

1. Create a named master administrator account.
2. Require password update and MFA setup where supported by the identity policy.
3. Assign the Keycloak master `admin` role to the named administrator.
4. Verify that the named administrator can log in and administer the realm.
5. Remove or disable temporary bootstrap credentials according to the deployment policy.

To grant prokube platform administration rights, assign the user to the `pk-admin` group in the prokube realm or use the prokube UI when it exposes the needed flow. Do not use the Keycloak master admin account for routine platform administration.

### Login 502 from Large Response Headers

A `502` during login can happen before the request reaches the application when a proxy on the request path rejects large headers, such as large cookies or identity-provider tokens. Login requests pass through Envoy Gateway (`main-gateway`), then the Istio ingress gateway, then the authentication service.

Find the hop that returns the `502`. Start with the Envoy Gateway proxy logs:

```bash
kubectl logs -n envoy-gateway-system \
  -l gateway.envoyproxy.io/owning-gateway-name=main-gateway --tail=200
```

If the request passed Envoy, continue with the Istio ingress gateway and authentication service logs.

The base platform configuration does not change header-size limits on any of these proxies. Raise a limit only on the hop that rejects the request, and do it in the deployment configuration rather than as a live patch. Envoy Gateway connection buffer limits (`ClientTrafficPolicy` `connection.bufferLimit`) are a separate setting and do not raise header-size limits.

For older deployments that still use ingress-nginx, see the [legacy documentation](https://docs.prokube.ai/latest/).

## MicroK8s Certificate Maintenance

MicroK8s is one option for very small self-managed prokube deployments. On long-running MicroK8s clusters, include certificate checks in the maintenance calendar. Expired internal certificates can break `kubectl`, web access through cluster components, and node-to-control-plane communication.

Check certificate validity on a MicroK8s node:

```bash
sudo microk8s.refresh-certs -c
```

Renew the API server and front-proxy client certificates:

```bash
sudo microk8s.refresh-certs -e server.crt
sudo microk8s.refresh-certs -e front-proxy-client.crt
```

In multi-node MicroK8s clusters, run the required renewal on each affected node and plan a short maintenance window. After renewal, restart MicroK8s if components do not recover cleanly:

```bash
sudo microk8s stop
sudo microk8s start
```

If the deployment uses a self-signed or private TLS certificate for the Kubernetes API or authentication integration, update the corresponding platform secret as part of certificate rotation. In deployments that use the legacy `k8s-cert` secret for authservice trust, recreate it with the renewed certificate and restart authservice:

```bash
kubectl delete secret k8s-cert -n istio-system
kubectl create secret generic k8s-cert \
  --from-file=k8s.crt=<your-tls-cert> \
  -n istio-system
kubectl rollout restart statefulset/authservice -n istio-system
```

Verify the exact secret name and namespace in the target deployment before applying this step; newer deployments may use a different trust distribution mechanism.

## Workspace Defaults and Image Pull Secrets

prokube workspaces are Kubernetes namespaces with platform-managed defaults. Two defaults are especially important for administrators: shared registry credentials and workspace resource quotas.

### Global Registry Credentials

prokube includes a secret propagation operator for shared image pull credentials. It watches registry credential secrets in the `ops` namespace whose names start with `regcred` and copies them into active namespaces.

During reconciliation, the operator:

- copies managed `regcred*` secrets from `ops` into other active namespaces;
- removes propagated copies when the source secret is removed from `ops`;
- patches `default*` service accounts, including `default`, `default-editor`, and `default-viewer`, so their `imagePullSecrets` include the managed registry credentials;
- preserves non-`regcred*` image pull secrets already present on those service accounts.

Use this mechanism for cluster-wide registry credentials that many workspaces need. For credentials intended for one workspace only, use the user-facing **Registry Credentials** flow instead; see [Kubernetes Resources](../platform/kubernetes.md#registry-credentials).

To inspect the current global credentials:

```bash
kubectl get secrets -n ops 'regcred*'
```

To verify propagation into a workspace:

```bash
kubectl get secrets -n <workspace> 'regcred*'
kubectl get serviceaccount default-editor -n <workspace> -o yaml
```

Treat global registry credentials as shared infrastructure secrets. Rotate them deliberately, verify affected workloads after rotation, and avoid using personal registry tokens for cluster-wide pulls.

### Workspace Resource Quotas

New workspaces receive a default `Profile` resource quota. The current platform patch sets a default pod limit of 100 pods per workspace:

```yaml
spec:
  resourceQuotaSpec:
    hard:
      count/pods: "100"
```

This prevents a single workspace from creating an unbounded number of pods and exhausting cluster capacity. Large pipeline runs, Katib experiments, distributed training jobs, and scale-out serving workloads can hit this limit quickly.

Users can see pod quota pressure in [System Status](../platform/system_status.md) and through quota warnings in the prokube UI. Administrators can inspect the live quota directly:

```bash
kubectl get resourcequota -n <workspace>
kubectl describe resourcequota -n <workspace>
```

To change quota for one workspace, edit the corresponding Kubeflow `Profile` or the generated `ResourceQuota`, depending on the deployment's reconciliation model. Prefer editing the authoritative `Profile` when the profile controller owns quota generation.

Example profile-level quota shape:

```yaml
apiVersion: kubeflow.org/v1
kind: Profile
metadata:
  name: <workspace>
spec:
  resourceQuotaSpec:
    hard:
      count/pods: "100"
      persistentvolumeclaims: "2"
      <storage-class>.storageclass.storage.k8s.io/requests.storage: 10Gi
```

The default comes from the `profiles-patches` ConfigMap of the `pk-user-management-operator`. The ConfigMap is generated from the operator's `patch_profiles.j2` template in the deployment repository, and the operator applies it to workspace `Profile` resources. To change the default, edit that template, or an environment overlay that overrides it, and roll the change out through the normal GitOps or release process. Do not patch generated resources by hand when GitOps or an operator will overwrite them.

Quota changes are capacity decisions. Before increasing limits, check node capacity, autoscaler behavior, storage class capacity, GPU availability, and expected concurrency for the workload class.

## Prometheus, Grafana, and Loki

prokube deployments commonly expose observability tools under these paths:

- Grafana: `/grafana`
- Prometheus: `/prometheus`
- Loki: through Grafana Explore or platform log tooling

Use [System Status](../platform/system_status.md) for quick platform health checks and [Observability](../platform/observability.md) for user-facing log search. Use Grafana, Prometheus, and Loki directly for administrator troubleshooting, capacity analysis, and advanced queries.

### Grafana

Grafana provides dashboards for cluster resources, GPU usage, MinIO, vLLM, and other platform components when those dashboards are installed.

Dashboards created interactively in the Grafana UI may be stored only in Grafana's internal database, depending on the deployment. For persistent dashboards, export JSON and provision it through Kubernetes ConfigMaps or the deployment's GitOps repository. See the upstream [Grafana dashboard provisioning documentation](https://grafana.com/docs/grafana/latest/administration/provisioning/#dashboards).

### Prometheus

Prometheus stores platform and workload metrics. Prefer Grafana dashboards for normal inspection. Use Prometheus or Grafana Explore when you need direct PromQL queries and have the required access.

Example vLLM metric query:

```text
sum(rate(vllm:generation_tokens_total{namespace="<workspace>",model_name="<model>"}[5m]))
```

### Loki

Loki stores container logs and can be queried through Grafana Explore when direct access is enabled.

Example namespace and app-label query:

```text
{namespace="<workspace>", app=~"my-app-prefix.*"}
```

Use `.*` in regular expressions. A bare `*` is not a valid replacement for regex wildcard matching.

Be careful with shared dashboards and broad Explore access. Depending on permissions, a Grafana dashboard or Loki query can expose logs from multiple namespaces. Do not publish log dashboards broadly unless namespace scoping and access controls have been verified.

### Auditing LLM Usage

Agent Gateway writes one access-log line per request. [Gateway Usage](../platform/gateway_usage.md), [LLM Usage and Cost](llm_usage.md), and [Request Activity](../platform/api_keys.md#request-activity) are built from these logs. Query them directly when you need fields or filters the UI doesn't offer, for example to find who used which model when a key shows unexpected cost.

Query the logs in Grafana Explore with Loki. The identity fields are not Loki labels, so parse them with `logfmt` and filter after parsing:

```text
{namespace="agentgateway-system", container="agentgateway"} |= "gen_ai.request.model" | logfmt | key_id="<key-uuid>"
```

Replace the last filter to search by owner, `key_owner="<user>"`, by calling workload, `caller=~".*/ns/<namespace>/sa/<service-account>"`, or by target, for example `target_kind="mcp" | target_workspace="<workspace>" | target_name="<server>"`.

| Field | Content |
|---|---|
| `key_id` | ID of the API key that authenticated the request, or `none`. |
| `workspace` | Workspace of that key, or `none`. |
| `key_owner` | Owner of that key, or `none`. |
| `traffic_class` | `external_key` for requests with a valid key, `internal` for in-cluster calls, `user_token` for requests signed in with a user or workload token, `unattributed` for requests without valid credentials. `user_token` means the token was valid, not that the request was authorized or succeeded. |
| `caller` | The Kubernetes ServiceAccount of the calling workload, as `<trust-domain>/ns/<namespace>/sa/<service-account>`, when the gateway could verify it. Otherwise `none`, for example for calls through the public endpoint. |
| `target_kind` | Kind of the called resource: `model`, `serving`, `mcp`, `memory`, `a2a`, `sandbox`, or `other`. |
| `target_name`, `target_workspace` | Name and workspace of the called resource, or `none`. The target workspace is independent of the key's `workspace`. |

Each line also contains the route, path, status, model, token counts, duration, and cost (`agw.ai.usage.cost.total`).

- Prompts, responses, tool arguments, and API keys are never logged.
- `key_owner` is personal data, such as an email address. Restrict who can read these logs.
- Logs are retained for 10 days by default. The **Max** time window in the usage views defaults to the same 10 days; it limits queries and does not change retention.
- For an agent, `caller` is the agent's ServiceAccount, not the user who started the conversation.

### Alertmanager

Alertmanager handles alert notification routing. In prokube deployments that use `kube-prometheus-stack`, Prometheus alerting rules are usually defined with `PrometheusRule` resources, while notification routing is defined with `AlertmanagerConfig` resources.

Use upstream references for the full API surface:

- [Alertmanager documentation](https://prometheus.io/docs/alerting/latest/alertmanager/)
- [Prometheus alerting rules](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/)
- [PrometheusRule API](https://prometheus-operator.dev/docs/api-reference/api/#monitoring.coreos.com/v1.PrometheusRule)
- [AlertmanagerConfig API](https://prometheus-operator.dev/docs/api-reference/api/#monitoring.coreos.com/v1beta1.AlertmanagerConfig)

List existing rules and routing configs:

```bash
kubectl get prometheusrules -A
kubectl get alertmanagerconfigs -A
```

To route critical alerts to Microsoft Teams, create a Teams Workflow that accepts webhook alerts, store the webhook URL in a Kubernetes Secret, and reference it from an `AlertmanagerConfig` using `msteamsv2Configs`.

Microsoft is retiring older Microsoft 365 connector workflows. Use Teams Workflows / Power Automate based incoming webhooks with `msteamsv2Configs`, not the older Teams connector configuration.

Create the webhook secret in the namespace selected by the Alertmanager configuration:

```bash
kubectl create secret generic msteams-webhook-secret \
  -n monitoring \
  --from-literal=webhook-url='<teams-workflow-webhook-url>'
```

Example route for alerts labeled `severity="critical"`:

```yaml
apiVersion: monitoring.coreos.com/v1alpha1
kind: AlertmanagerConfig
metadata:
  name: critical-alerts-to-teams
  namespace: monitoring
spec:
  receivers:
    - name: teams-critical
      msteamsv2Configs:
        - sendResolved: true
          title: '[prokube] {{ template "msteamsv2.default.title" . }}'
          webhookURL:
            name: msteams-webhook-secret
            key: webhook-url
  route:
    receiver: teams-critical
    matchers:
      - name: severity
        matchType: =
        value: critical
```

Example `PrometheusRule` for pods that remain in `CrashLoopBackOff`:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: workspace-crashloop-alerts
  namespace: monitoring
  labels:
    role: alert-rules
spec:
  groups:
    - name: workspace-crashloop
      rules:
        - alert: PodCrashLooping
          expr: >
            max_over_time(
              kube_pod_container_status_waiting_reason{
                job="kube-state-metrics",
                namespace="<workspace>",
                reason="CrashLoopBackOff"
              }[3m]
            ) >= 1
          for: 3m
          labels:
            severity: critical
          annotations:
            summary: Pod in {{ $labels.namespace }} is crash looping.
            description: >
              Pod {{ $labels.namespace }}/{{ $labels.pod }} container
              {{ $labels.container }} has been waiting with reason
              CrashLoopBackOff for more than 3 minutes.
```

### KServe and Knative Service Alerts

Alerting on KServe/Knative service health requires the relevant Knative custom-resource metrics to be exported by kube-state-metrics. Verify the metric names and labels in Prometheus before deploying production alert rules.

This pattern applies to default serverless KServe deployments that use Knative Revisions. It does not apply to every deployment mode.

If kube-state-metrics is configured to expose Knative `Revision` readiness, a rule can alert when no revision for a service is ready. Example expression shape:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: knative-service-revision-alerts
  namespace: monitoring
  labels:
    role: alert-rules
spec:
  groups:
    - name: knative-revision-alerts
      rules:
        - alert: KnativeServiceCompletelyDown
          expr: |
            label_replace(
              kube_customresource_knative_revision{type="Ready"} == 0,
              "service_name", "$1", "name", "^(.*)-[0-9]+$"
            )
            unless on(namespace, service_name)
            label_replace(
              kube_customresource_knative_revision{type="Ready"} == 1,
              "service_name", "$1", "name", "^(.*)-[0-9]+$"
            )
          for: 2m
          labels:
            severity: critical
          annotations:
            summary: Knative service {{ $labels.service_name }} is completely down.
            description: No ready revision exists for {{ $labels.namespace }}/{{ $labels.service_name }}.
```

Treat this as a starting point. Confirm the metric name, labels, revision naming convention, and namespace selection in the installed kube-state-metrics configuration before enabling paging alerts.

### Katib Suggestion Controller OOM

Large Katib experiments, especially Bayesian optimization workloads, can exhaust the suggestion controller's memory. Symptoms include new trials no longer being created and `OOMKilled` restarts on Katib suggestion-controller pods.

Inspect the controller state:

```bash
kubectl get pods -n kubeflow | grep katib
kubectl describe pod <katib-suggestion-pod> -n kubeflow
kubectl logs <katib-suggestion-pod> -n kubeflow --previous
```

Increase suggestion-controller CPU and memory in the authoritative Katib configuration for the deployment, commonly the `katib-config` ConfigMap or Helm/Kustomize values that render it. In GitOps-managed clusters, update the deployment repository instead of live-editing generated resources.

After rollout, verify that the suggestion pod stays running and that experiments create new trials again. If OOMs continue, reduce experiment parallelism or search-space size, or choose a lighter suggestion algorithm.

## API Key Request Limits

Per-key request limits are optional and off by default. The optional `agentgateway-ratelimit` platform component enables them. It deploys the rate-limit service, one Envoy Ratelimit replica with an in-memory Redis in `agentgateway-system`, and turns on limit handling in pk-ui and the Agent Gateway controller (pk-ui value `aiGateway.rateLimit.enabled: true`). Only then do the **Requests Per Minute** field and the **Rate Limit** column appear on [API Keys](../platform/api_keys.md#request-limits). Keep the service and the pk-ui setting enabled together: without the service, keys accept limits that are never enforced.

Operational behavior:

- Limits fail open. While the rate-limit service or Redis is unavailable, requests are allowed and authentication keeps working. A key can show **Propagated** even though no limit is enforced at that moment.
- Counters live only in Redis memory. Restarting Redis resets every key's current minute.
- The bucket is the key's ID, shared across all routes and gateway replicas, and kept across key rotation and limit changes.
- Disabling the component removes the runtime and stops adding limits to gateway policies. Until the controller has reconciled, existing policies fail open.

The platform ships alerts for the component: `AgentGatewayRateLimitUnavailable` and `AgentGatewayRateLimitRedisUnavailable` (limits are bypassed), `AgentGatewayRateLimitRuntimeRestarted`, `AgentGatewayRateLimitConfigLoadErrors`, and `AgentGatewayRateLimitRedisErrors`. Investigate with the rate-limit service logs and Deployment readiness, restore configuration through GitOps, then verify that a key with a small limit receives `429` after its allowed requests.

## Related Pages

- [Admin Overview](index.md)
- [User Management](user_management.md)
- [File Storage](../platform/file_storage.md)
- [Platform Databases](../platform/databases.md)
- [Observability](../platform/observability.md)
- [Model Serving Autoscaling](../mlops/model_serving_autoscaling.md)
