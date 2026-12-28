# MLflow

prokube provides a central MLflow tracking server for experiment tracking, artifact logging, and model registry workflows.

::: info MLflow references
References:

- [MLflow documentation](https://mlflow.org/docs/latest/index.html)
- [MLflow Python API](https://mlflow.org/docs/latest/python_api/index.html)
- [MLflow Model Registry](https://mlflow.org/docs/latest/model-registry.html)
- [mlflow-oidc-auth](https://github.com/mlflow-oidc/mlflow-oidc-auth)
:::

## Access MLflow

Open **MLflow** from the prokube UI sidebar. MLflow opens in a separate browser tab or window at:

```text
https://<your-prokube-domain>/mlflow/
```

MLflow is not scoped by the prokube workspace selector. It is a central service with its own MLflow permissions. Selecting a different workspace in the prokube UI does not change which MLflow experiments, runs, or registered models you can see.

prokube uses the open-source [`mlflow-oidc-auth`](https://github.com/mlflow-oidc/mlflow-oidc-auth) plugin for MLflow authentication and authorization. If your browser session is not already authenticated for MLflow, the MLflow tab redirects you to the OIDC login flow. Sign in with your prokube identity, then continue to the MLflow UI.

After login, you can create and compare runs, inspect artifacts, and manage registered models.

![Successful run in MLflow](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/mlops/mlflow/successfull-run-in-mlflow.png)

## Sign Out

MLflow keeps its own login session, separate from your prokube session:

- Signing out of MLflow also ends your Keycloak session. If Keycloak asks, confirm the sign-out.
- Signing out of prokube does not end the MLflow session. It ends at most 12 hours after you signed in to MLflow.
- If an administrator disables your account, your MLflow browser session ends within about 5 minutes.
- If you open MLflow first, the next prokube application asks for your password again.

To sign out completely, for example on a shared computer, sign out of MLflow and then sign out in the prokube UI.

## Use MLflow from a Lab

For programmatic access from a [JupyterLab](../labs/jupyterlab.md), [VS Code Lab](../labs/vscode.md), pipeline component, or external script, create a personal access token in MLflow and configure the MLflow client with basic-auth-style environment variables.

### Create a Personal Access Token

In the MLflow UI, click **Permissions**, open the **Tokens** tab, and click **Create token**. Enter a name and an expiry date, then copy the token immediately; it is shown only once.

![Create token dialog on the MLflow Permissions Tokens tab](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/mlops/mlflow/create-token-ui.png)

Each token has a name and expires after at most one year. You can hold several tokens, for example one per Lab or pipeline; creating a new token does not invalidate the others. Delete tokens you no longer need from the **Tokens** tab; a deleted token stops working immediately.

Tokens that existed before the upgrade to mlflow-oidc-auth 11 appear on the **Tokens** tab as `default`, marked *Carried over*, and keep working. A carried-over token that had no expiry date now expires one year after the upgrade; replace it in notebooks, secrets, and workloads before then.

### Configure the MLflow Client

Set these variables before using the MLflow Python client:

```python
import os

os.environ["MLFLOW_TRACKING_URI"] = "https://<your-prokube-domain>/mlflow/"
os.environ["MLFLOW_TRACKING_USERNAME"] = "your-email@example.com"
os.environ["MLFLOW_TRACKING_PASSWORD"] = "<your-personal-access-token>"
os.environ["MLFLOW_ENABLE_PROXY_MULTIPART_UPLOAD"] = "true"
```

Then log a first run from a Lab:

```python
import mlflow
from sklearn import datasets, svm

iris = datasets.load_iris()
model = svm.SVC().fit(iris.data, iris.target)

mlflow.set_experiment("my-experiment")

with mlflow.start_run():
    mlflow.log_param("model", "SVC")
    mlflow.log_param("dataset", "iris")
    mlflow.log_metric("accuracy", 0.97)
    mlflow.log_metric("f1_score", 0.96)
    mlflow.sklearn.log_model(
        sk_model=model,
        name="model",
    )
```

Refresh the MLflow UI after the run completes to inspect the experiment, metrics, artifacts, and model.

The public [`prokube/examples`](https://github.com/prokube/examples) repository contains runnable MLflow notebooks. Managed Labs clone it into `~/examples` by default.

Relevant examples:

| Example | Use when |
|---|---|
| [`mlflow/mlflow-quickstart-example.ipynb`](https://github.com/prokube/examples/blob/main/mlflow/mlflow-quickstart-example.ipynb) | You want a minimal notebook that logs parameters, metrics, and a model to MLflow. |
| [`mlflow/mlflow-image-example.ipynb`](https://github.com/prokube/examples/blob/main/mlflow/mlflow-image-example.ipynb) | You want to log image artifacts in addition to scalar metrics. |
| [`mlflow/mlflow-kfp-example.ipynb`](https://github.com/prokube/examples/blob/main/mlflow/mlflow-kfp-example.ipynb) | You want to use MLflow tracking inside a Kubeflow Pipeline. |
| [`mlflow/mobile-price-classification`](https://github.com/prokube/examples/tree/main/mlflow/mobile-price-classification) | You want a pipeline-oriented example that tracks a model and registers it in MLflow. |

MLflow artifacts are stored through platform-managed file storage. For general file browsing and S3-compatible client access, see [File Storage](../platform/file_storage.md).

## Permissions and Naming

MLflow permissions are independent of prokube workspace membership.

Default behavior:

- you can create experiments, runs, and registered models;
- you receive manage permissions on MLflow resources you create;
- other users do not automatically get access to your MLflow resources;
- MLflow admins can manage users, service accounts, groups, and permissions.

Common permission levels:

| Level | Use for |
|---|---|
| **READ** | Serving workloads and reviewers that only need to read experiments, runs, registered models, and model versions. |
| **EDIT** | Training workloads that need to create runs, log metrics and artifacts, or create model versions, but should not delete resources or manage permissions. |
| **MANAGE** | Users or admin-owned service accounts that need full control, including permission changes and cleanup of old experiments, runs, or model versions. |

Administrators can grant access to users or groups. Group-based permissions are the preferred pattern for team resources because they avoid granting access user by user.

MLflow administrators manage users, groups, service accounts, and permissions in the MLflow OIDC permissions UI, where the deployment exposes it. They can also manage every experiment, run, registered model, and prompt. Treat MLflow admin access as platform-level access: it can expose experiments and artifacts across teams.

Keycloak group and role changes apply to MLflow at the next login. To apply them earlier, sign out of MLflow and sign in again.

For shared workspaces, MLflow service-account tokens are the recommended way to authenticate shared pipelines and scheduled jobs. Ask an administrator to create an MLflow service account and generate a token for it instead of storing one person's personal token in a shared namespace.

For team workflows, create shared experiments and registered models owned by a group or service account, then grant group permissions explicitly. Avoid building pipelines around one user's personal MLflow token; when that user rotates or loses the token, scheduled jobs fail.

Experiment names, prompt names, and registered model names are global in the central MLflow instance. If a name already exists and you do not have access to it, MLflow may return a permission error rather than a simple name-conflict message.

## Use MLflow in Pipelines

Pipeline components need MLflow credentials at runtime. Store the tracking URI, username, and token in a Kubernetes secret in the workspace namespace, then inject the values into the tasks that use MLflow.

::: warning Personal tokens in workspace secrets
Every contributor with permission to view or edit Kubernetes secrets in the workspace namespace can read this token. A personal MLflow token grants access as your MLflow user. In shared workspaces, use an MLflow service-account token created by an administrator instead of a personal token.
:::

Create the secret from a Lab in the target workspace, or create it from the prokube UI under **K8s Secrets**. See [Kubernetes Secrets](../platform/kubernetes.md#kubernetes-secrets).

```bash
kubectl create secret generic mlflow-credentials \
  --from-literal=MLFLOW_TRACKING_URI='https://<your-prokube-domain>/mlflow/' \
  --from-literal=MLFLOW_TRACKING_USERNAME='your-email@example.com' \
  --from-literal=MLFLOW_TRACKING_PASSWORD='<your-personal-access-token>'
```

Inject it into Kubeflow Pipelines tasks with `kfp-kubernetes`:

```python
from kfp import dsl, kubernetes


def add_mlflow_env(task: dsl.PipelineTask) -> dsl.PipelineTask:
    kubernetes.use_secret_as_env(
        task,
        secret_name="mlflow-credentials",
        secret_key_to_env={
            "MLFLOW_TRACKING_URI": "MLFLOW_TRACKING_URI",
            "MLFLOW_TRACKING_USERNAME": "MLFLOW_TRACKING_USERNAME",
            "MLFLOW_TRACKING_PASSWORD": "MLFLOW_TRACKING_PASSWORD",
        },
    )
    return task
```

For a complete pipeline example, see [`mlflow/mlflow-kfp-example.ipynb`](https://github.com/prokube/examples/blob/main/mlflow/mlflow-kfp-example.ipynb).

## Send Traces

MLflow records traces of LLM and agent applications in experiments. For instrumentation, see the upstream [MLflow Tracing](https://mlflow.org/docs/latest/genai/tracing/) documentation.

With the MLflow client configured as in [Configure the MLflow Client](#configure-the-mlflow-client), MLflow's own tracing APIs log traces to the central MLflow instance. Applications instrumented with OpenTelemetry can export traces to MLflow directly:

| Setting | Value |
|---|---|
| Endpoint | `https://<your-prokube-domain>/mlflow/v1/traces` |
| Protocol | OTLP/HTTP with protobuf or JSON payloads; OTLP/gRPC is not supported |
| Authentication | HTTP Basic auth with your MLflow username and a [personal access token](#create-a-personal-access-token) |
| Target experiment | `x-mlflow-experiment-id` header with the experiment ID; required |

The token's user needs **EDIT** or **MANAGE** permission on the target experiment. Find the experiment ID on the experiment page in the MLflow UI, or with `mlflow.get_experiment_by_name("my-experiment").experiment_id`.

For OpenTelemetry SDKs that read the standard environment variables:

```bash
AUTH=$(printf '%s:%s' "$MLFLOW_TRACKING_USERNAME" "$MLFLOW_TRACKING_PASSWORD" | base64 | tr -d '\n')
export OTEL_EXPORTER_OTLP_TRACES_ENDPOINT="https://<your-prokube-domain>/mlflow/v1/traces"
export OTEL_EXPORTER_OTLP_TRACES_PROTOCOL="http/protobuf"
export OTEL_EXPORTER_OTLP_TRACES_HEADERS="Authorization=Basic%20${AUTH},x-mlflow-experiment-id=<experiment-id>"
```

Header values in `OTEL_EXPORTER_OTLP_TRACES_HEADERS` are URL-encoded, so the space after `Basic` is written as `%20`. In Python, install `opentelemetry-exporter-otlp-proto-http` and use its `OTLPSpanExporter`, which reads these variables.

For shared or long-running services, use an MLflow service-account token instead of a personal token; see [Permissions and Naming](#permissions-and-naming).

## Deploy MLflow Models with KServe

prokube can deploy models tracked in MLflow through KServe using `mlflow://` storage URIs. In the prokube UI, open **Models**, click **Deploy Model**, and use **Import from MLflow** to select a model from the MLflow registry or a run artifact.

The resulting KServe `InferenceService` uses the MLflow-aware storage initializer to download model artifacts through the MLflow API. This avoids exposing the underlying file-storage credentials to the workspace namespace.

For UI steps and KServe-specific details, see [Model Serving](model_serving.md#mlflow-model-registry).

Supported URI patterns include:

```text
mlflow://models/<model-name>/<version>
mlflow://models/<model-name>/latest
mlflow://models/<model-name>/staging
mlflow://models/<model-name>/production
mlflow://runs/<run-id>/artifacts/<path>
mlflow://runs/<run-id>/<path>
```

The workspace namespace must contain an `mlflow-credentials` secret with `MLFLOW_TRACKING_URI`, `MLFLOW_TRACKING_USERNAME`, and `MLFLOW_TRACKING_PASSWORD` for the storage initializer to access MLflow.

## Troubleshooting

| Symptom | Check |
|---|---|
| MLflow opens a login page | This is expected if your browser has no active MLflow OIDC session. Sign in with your prokube identity. |
| Python logs to local files instead of central MLflow | Verify `MLFLOW_TRACKING_URI`, `MLFLOW_TRACKING_USERNAME`, and `MLFLOW_TRACKING_PASSWORD` are set before importing or using MLflow. |
| `401 Unauthorized` | The token is missing, expired, or invalid. Generate a new token and update the environment variable or Kubernetes secret. |
| `403 Forbidden` | The MLflow user or token is valid, but lacks permission for the experiment, model, or admin action. This can also happen when another user already created an experiment or registered model with the same global name. Request access from the resource owner or an MLflow admin, or choose a different name. |
| Creating an experiment or model fails with a permission error | The name may already exist globally and belong to another user or team. Use a different name or ask an MLflow admin for access. |
| Pipeline task cannot authenticate to MLflow | Check that the `mlflow-credentials` secret exists in the same workspace namespace as the pipeline run and contains all required keys. |
| KServe cannot import an `mlflow://` model | Check the `mlflow-credentials` secret and confirm that the cluster has the MLflow storage initializer enabled. |
| OpenTelemetry export returns `403 Forbidden` | Check that the `x-mlflow-experiment-id` header is set and names an existing experiment, and that the token's user has **EDIT** or **MANAGE** permission on it. |
| A client stops working after some time | The token expired or was deleted. Create a new token and update all notebooks, secrets, and workloads that still use the old one. |
| Model is not found in the registry | Model names are global. Verify the exact registered model name, version or alias, and your permissions. |

## Garbage Collection

Deleting MLflow experiments, runs, registered models, or model versions in the UI is usually a soft delete. Names and artifacts can remain in the backend until an administrator runs MLflow garbage collection for the deployment.

Garbage collection is irreversible. Before running it, administrators should confirm the target backend store, artifact store, retention policy, and backup state. Do not run GC from a user Lab against the central MLflow instance unless the platform team has explicitly approved that procedure.
