# LLM Serving

LLM Serving deploys self-hosted models as OpenAI-compatible inference endpoints on KServe. It supports text generation, embedding, reranking, text-to-speech, and speech-to-text models. Use it when you want to host a model in the cluster instead of calling an external provider such as OpenAI, Anthropic, or Gemini.

::: info Upstream references
LLM Serving builds on:

- [KServe](https://kserve.github.io/website/) for the serving control plane and OpenAI-compatible protocol
- [vLLM](https://docs.vllm.ai/) and [KServe's HuggingFace runtime](https://kserve.github.io/website/latest/modelserving/v1beta1/llm/huggingface/) for text generation and embeddings
- [Hugging Face Text Embeddings Inference (TEI)](https://huggingface.co/docs/text-embeddings-inference) for CPU-optimized embeddings
- [faster-whisper](https://github.com/SYSTRAN/faster-whisper) for CPU speech-to-text
:::

LLM Serving is an AgentOps capability. For classic model serving with scikit-learn, PyTorch, and similar predictors, see [Model Serving](../mlops/model_serving.html). Both features use KServe, but they provide different deployment forms and endpoints.

## When to Use LLM Serving

- Host an open-weight model (Llama, Mistral, Qwen, Gemma, and similar) in-cluster instead of calling an external API.
- Serve embedding or reranking models for retrieval workloads.
- Serve text-to-speech or speech-to-text models.
- Provide an in-cluster model for a kagent [Agent](agents.html) via an **Internal** Model Configuration, with or without tool calling.
- Keep model traffic and data inside the cluster instead of sending it to an external provider.

If you only need OpenAI, Anthropic, or Gemini, create a Model Configuration directly instead. See [Agents: Choose or Create a Model Configuration](agents.html#_2-choose-or-create-a-model-configuration).

## Deploy a Model

Open **LLM Serving** in the sidebar. The page lists the models deployed in the selected workspace. If llm-d is enabled, these models are on the **Default** pane, and [llm-d services](#llm-d-services) have their own pane.

Click **Deploy Model** and choose a preset, or select **Deploy Custom Model** to configure the deployment from scratch. Presets provide curated defaults and can be searched or filtered by GPU count, task type, and verification status. Both paths open the same form:

- **Deployment Name**: unique name in the workspace.
- **Model Type**: Text Generation, Embedding, Reranking, Text to Speech, or Speech to Text. Typing a HuggingFace-style model ID (`org/model`) auto-detects the type.
- **Model ID**: a HuggingFace model ID, for example `meta-llama/Llama-2-7b-chat-hf`.
- **Model Weights Source**: **Download from Hugging Face** fetches the weights when the model starts. **Use cached weights (recommended)** appears when a [cache](#cache-model-weights) for the model is ready. **Advanced: use custom S3/PVC location** takes an `s3://` or `pvc://` location that you manage yourself.
- **Runtime**: filtered to the runtimes that support the selected type.

| Model type | Available runtimes |
|---|---|
| Text Generation | HuggingFace (recommended), vLLM |
| Embedding | HuggingFace, TEI (CPU-optimized), vLLM |
| Reranking | HuggingFace, vLLM |
| Text to Speech | vLLM Omni |
| Speech to Text | vLLM Omni, faster-whisper (CPU, no GPU required) |

vLLM and vLLM Omni require a custom ClusterServingRuntime.

If the model is gated on Hugging Face, the form warns you before deploying. Accept the license on huggingface.co and create an access token. Then select **Create Hugging Face credential** in the warning, enter the token as `HF_TOKEN`, and save. Keep the suggested Secret name `storage-config`: deployments read the token from this Secret, and [cache downloads](#gated-models) can use it as well. If the Secret exists but is incomplete, the button reads **Edit Hugging Face credential**. A gated deployment fails without the token. The same action is offered on the model's detail page, for example after a failed download.

Select **Or edit YAML manifest directly** if the form does not cover a setting you need, such as extra container arguments. The editor accepts exactly one InferenceService; additional YAML documents, such as a KEDA `ScaledObject`, are rejected.

## Cache Model Weights

Without a cache, every model pod downloads its weights from Hugging Face when it starts. For large models, this is slow and depends on Hugging Face being reachable, and it repeats for every redeploy and every new replica. Managed model caching downloads a preset's weights once into storage in the cluster. Later deployments load them from there.

Caching is available for curated presets with a Hugging Face model. For custom models, store the weights yourself and use **Advanced: use custom S3/PVC location**.

### Choose a Destination

| Destination | Behavior |
|---|---|
| **Workspace S3** (default) | Stores the weights in the workspace bucket under `model-cache/`, by default `s3://<workspace>-data/model-cache/...`. Each model pod still copies the weights at startup, but from in-cluster storage instead of Hugging Face. Any number of replicas can use the same cache. |
| **Dedicated PVC** | Available only when an administrator has enabled it. See [Model Cache PVCs](../admin/storage.html#model-cache-pvcs). Creates a new PersistentVolumeClaim that holds only this cache. KServe mounts the claim read-only into the model pods instead of copying the weights. |

For a PVC cache, the access mode decides where replicas can run:

- `ReadWriteOnce`: the claim attaches to one node at a time. All replicas must run on that node; a replica scheduled on another node cannot start.
- `ReadWriteOncePod`: only one pod can use the claim, so the model is limited to one replica.
- `ReadWriteMany`: replicas can run on several nodes, if the StorageClass supports it.

If a model needs replicas on several nodes and no `ReadWriteMany` option is offered, use workspace S3.

### Cache a Preset

1. Open **LLM Serving**, select **Deploy Model**, and find the preset. Each cacheable preset card shows its cache status.
2. Select **Cache this model**. The dialog shows the model, the Hugging Face revision it resolved to, and the file format.
3. If an administrator has enabled PVC caches, the dialog shows **Storage destination**. Choose **Workspace S3** or **Dedicated PVC**. For a PVC, select the StorageClass, access mode, and claim size within the displayed limits. Otherwise, the cache goes to workspace S3.
4. For a gated model, the dialog shows a **Hugging Face credential** field. Select the Secret that holds your token, or create one with **Create Hugging Face credential**. See [Gated Models](#gated-models).
5. Select **Start caching**.

![Cache dialog with Dedicated PVC selected, showing StorageClass, access mode, and claim size](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/llm-serving/model-cache-dialog-pvc.png)

The download runs as a Kubernetes Job in the workspace.

#### Gated Models

Some Hugging Face models, such as Llama and Gemma, are gated: you must accept the model's license on huggingface.co, and downloads need an access token. Public models need no token, and the dialog does not show the credential field for them.

To cache a gated model, the token must be in a workspace Secret with the key `HF_TOKEN` and the label `prokube.ai/credential-type=huggingface`. The credential field lists only Secrets with this label. **Create Hugging Face credential** creates such a Secret, `storage-config`, which direct deployments use as well. To use a Secret created with `kubectl`, label it:

```bash
kubectl create secret generic hf-token -n <workspace> --from-literal=HF_TOKEN=<token>
kubectl label secret hf-token -n <workspace> prokube.ai/credential-type=huggingface
```

Deployments from a ready cache do not need the token.

### Monitor a Cache

The status on the preset card shows the state of the cache:

![Preset cards with a Cached status and estimated size, and Not cached presets with a Cache this model button](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/llm-serving/model-cache-preset-status.png)

| Status | Meaning |
|---|---|
| **Caching** | The download Job is running. |
| **Cached** | The cache is ready. The card shows its estimated size. |
| **Cached revision is stale** | The preset now points to a newer Hugging Face revision. Models already deployed from the old cache keep running on it, but new deployments cannot use it. Select **Cache this model** to cache the current revision. |
| **Cache failed** | The download failed. Open the cache details to read the logs. |

For **Caching**, **Cached**, and **Cache failed**, select the status to open **Model cache details**. It shows the destination and revision, and offers **View logs**, **Cancel** for a running download, and **Copy URI** for a ready cache.

![Model cache details for a ready S3 cache with Copy URI, Delete cached weights, and Deploy from cache actions](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/llm-serving/model-cache-details.png)

### Deploy from a Cache

Select **Deploy from cache** in the cache details. You can also open the preset as usual: when a ready cache exists, **Model Weights Source** defaults to **Use cached weights (recommended)**. If the model has more than one ready cache, for example one in S3 and one on a PVC, select the one to use.

![Model Weights Source in the deploy form with a PVC cache selected under Use cached weights](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/llm-serving/model-weights-source-cached.png)

### Delete Cached Weights

Deleting a model does not delete its cached weights, so the next deployment can reuse them. To free the storage, open the cache details, select **Delete cached weights**, and type the cache ID to confirm.

- Cleanup is blocked while a model still uses the cache. Delete those models or deploy them from another source first.
- For a PVC cache, the whole claim is deleted. Whether the underlying volume and its data are removed depends on the StorageClass reclaim policy.
- A failed or cancelled cache keeps its partial data and cannot be reused or overwritten. Delete its cached weights before you cache the model again.

![Delete cached weights dialog blocked because a deployed model still uses the cache](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/llm-serving/model-cache-cleanup-blocked.png)

For an S3 cache, cleanup runs as a Kubernetes Job in the workspace, and the dialog shows the Job status and logs. For a PVC cache, the dialog shows the status of the claim deletion.

![Cleanup in progress with the cleanup Job status and logs](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/llm-serving/model-cache-cleanup-logs.png)

If cleanup fails, some objects may already be deleted. For a failed S3 cleanup, remove the remaining objects under the cache's prefix, then confirm manual cleanup in the dialog. If the dialog shows that the cleanup state is unknown, ask an administrator to check the cleanup Job and the cache record.

## Advanced Configuration

The **Advanced Configuration** section is collapsed by default. It covers:

- [**Deployment Mode**](https://kserve.github.io/website/docs/concepts/architecture/control-plane): **Serverless (Knative)** is the default and supports scale-to-zero. **Raw (also called Standard in newer KServe versions) Deployment** creates a plain Kubernetes Deployment for clusters without Knative or for [KEDA](https://keda.sh/docs/latest/concepts/scaling-deployments/) autoscaling. Raw deployments require at least one replica.
- **Runtime settings**: vLLM-based runtimes support quantization options such as AWQ, GPTQ, and FP8, and data types such as Float16, BFloat16, and Float32. The HuggingFace runtime uses vLLM internally, so these settings also apply to it.
- **Resource Requests**: configure CPU, memory, and GPU count and type. GPU options come from the cluster inventory. If limits are left blank, the CPU limit defaults to twice the request and the memory limit matches the request. For a CPU-only model on a vLLM-based runtime, part of the memory limit is reserved for vLLM's KV cache: the size the preset sets, otherwise 4 GiB for text generation and 1 GiB for embedding and reranking. The memory limit must be larger than the cache.
- **Auto-Scaling**: configure minimum and maximum replicas, with a maximum of 10. Serverless mode allows a minimum of 0 for scale-to-zero; Raw Deployment requires at least one replica.
- **Automatic tool calling**: configure support for agents that use MCP tools. See [Enable Tool Calling for Agents](#enable-tool-calling-for-agents).

Raw deployments can use [HPA](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/) for CPU or memory-based scaling, or [KEDA](https://keda.sh/docs/latest/concepts/scaling-deployments/) for custom Prometheus metrics such as vLLM token throughput. KEDA requires a PromQL query and a scale threshold calibrated against observed traffic. KEDA is configured on the model itself: KServe creates and removes the `ScaledObject` `<deployment-name>-predictor`. See [Configure KEDA in LLM Serving](../mlops/model_serving_autoscaling.html#configure-keda-in-llm-serving) for the details and calibration.

![Deployment form for all-MiniLM-L6-v2 with the TEI runtime, KEDA selected, and a calibration notice](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/llm-serving/deploy-model-keda-autoscaler.png)

## Set Runtime Environment Variables

Use **Environment Variables** for settings passed to the model container, for example `VLLM_LOGGING_LEVEL=DEBUG` for a vLLM runtime.

1. When deploying, expand **Advanced Configuration** and find **Environment Variables**. For an existing model, select **Edit** from the list or detail page and find the same section.
2. Select **Add Variable** and enter the name and value. Use the minus button to remove a row.
3. Select **Deploy** for a new model or **Save Changes** when editing.

The form accepts up to 50 variables. Names that the platform manages are rejected: `HF_TOKEN`, `VLLM_CPU_KVCACHE_SPACE`, `PORT`, `K_SERVICE`, `K_CONFIGURATION`, `K_REVISION`, and Kubernetes service-discovery variables such as `KUBERNETES_SERVICE_HOST`.

Editing a model changes only the variables managed by the form. Variables set in YAML, such as Secret references, and platform-managed variables such as `HF_TOKEN` are kept. The form can't add a row with one of their names.

::: warning Credentials
Form values are stored in plain text. Don't paste tokens or passwords here. Store credentials in a [Kubernetes Secret](../platform/kubernetes.html#kubernetes-secrets) and reference its key with `valueFrom.secretKeyRef` in the YAML editor. For gated-model downloads, use the `HF_TOKEN` setup described above instead of adding a literal variable.
:::

## Enable Tool Calling for Agents

Not every runtime supports OpenAI-style tool calling. The **Enable automatic tool calling** option appears only for **vLLM** and **HuggingFace** text-generation models. It is not available for TEI, vLLM Omni, faster-whisper, or other model types.

If you plan to attach MCP tools to a kagent agent that uses this model (an **Internal** Model Configuration), turn this on and select a **Tool-call parser** matching the model's tool-call format:

| Parser | Matches |
|---|---|
| Hermes | Qwen 2.5, QwQ, and Nous Hermes formats |
| Qwen3 XML | Qwen3-Coder tool-call format |
| Llama 3 JSON | Llama models using JSON tool calls |
| Pythonic | Llama models using Python-style tool calls |
| Mistral | Mistral tool-call format |
| DeepSeek V3 | DeepSeek V3 format |
| DeepSeek V3.1 | DeepSeek V3.1 format |

![LLM deployment form with automatic tool calling and parser selection](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/llm-serving/automatic-tool-calling.png)

This list matches the parsers built into the platform's currently deployed vLLM runtime and may change as that runtime is upgraded; use YAML editing for a parser or chat template not listed here. Without a matching parser, an agent's tool calls against this model will not work reliably even though the Model Configuration and deployment are otherwise valid.

## Test a Deployed Model

Open a **Ready** model from the list. Text-generation models have a **Chat** tab with a built-in streaming chat tester. Embedding and reranking models have an **API** tab. Audio models have an **API** or **Test** tab, depending on the task. These tabs show the endpoint path and a ready-to-run `curl` example for the supported operation.

The **Configuration** tab summarizes the model's settings and endpoints. For a KEDA model, **Scaling** shows the **ScaledObject**, **KEDA Metric**, and **KEDA Threshold**; a model scaled by your own scaler shows **External (user-managed)**. For troubleshooting, use the **Metrics**, **Logs**, and **Conditions** tabs. While model weights are downloading, a storage panel shows download progress and errors instead of the usual tabs.

The **Traffic** tab shows who calls the model through Agent Gateway, by [source](../platform/gateway_usage.html#sources), with failures, tokens, and estimated cost. A self-hosted model shows **No price set** until an administrator [sets a price](../admin/llm_usage.html#model-pricing). Calls to the model's cluster-internal address bypass Agent Gateway and are not counted.

![Traffic tab of a self-hosted model with calls by source and the call trend](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/llm-serving/llm-model-traffic-tab-framed.png)

## Edit a Model

From the model list or detail page, select **Edit** to change Model Type, Quantization, Data Type, tool-calling settings, [Environment Variables](#set-runtime-environment-variables), resource requests and limits, or auto-scaling. Model ID, runtime, and deployment mode are read-only in this form. To use a different deployment mode, deploy a new model.

For a Standard (Raw) deployment, scroll below **Resources** and **Auto-Scaling** to find **Autoscaler Mode**. **External (user-managed)** is offered only for models that already use it. Switching into or out of KEDA is not possible in place, so the edit form disables those choices. The query and threshold of a KEDA model stay editable. To change to or from KEDA, redeploy the model or ask an administrator to coordinate the autoscaler handoff.

## External Access

The endpoints on the model's **Chat** and **API** tabs are external URLs served through [Agent Gateway](../platform/agent_gateway.html). External clients, such as SDKs, CI jobs, and applications outside the cluster, call them with an API key scoped to the model. See [API Keys](../platform/api_keys.html). The URL depends on the model type:

| Model type | URL pattern |
|---|---|
| Text Generation, Embedding, Reranking | `/svc/ai/<workspace>/models/<deployment-name>/v1/...` |
| Text to Speech, Speech to Text | `/svc/serving/<workspace>/<deployment-name>/openai/v1/audio/...` |

Models granted through [External Models](../admin/external_models.html) use the `/svc/ai` pattern with the route ID chosen in the grant. They are not listed as individual services on the API Keys page, so they need a Bearer-format key with **All external AI models**, **All AI models**, or **Full workspace access**.

To use a deployed model from a kagent agent instead of an external client, create an **Internal - OpenAI-compatible** Model Configuration and pick this model from the **LLM Serving model** dropdown. See [Agents](agents.html#_2-choose-or-create-a-model-configuration).

## llm-d Services

llm-d services are KServe [LLMInferenceService](https://kserve.github.io/website/docs/model-serving/generative-inference/llmisvc/llmisvc-overview) resources. Requests pass through the [llm-d](https://llm-d.ai/docs/architecture) scheduler, which picks a replica by load and prefix-cache state instead of round-robin. The resource also supports prefill/decode disaggregation and multi-node serving.

::: warning Preview
llm-d services are a preview. Know these limits before you rely on them:

- Only chat completions are routed, including streaming.
- Only workspace-wide model keys work. A key can't be limited to one llm-d service.
- The form deploys KServe's default llm-d runtime, which needs NVIDIA GPUs.
- Prefill/decode disaggregation, multi-node serving and autoscaling are not validated on prokube.
:::

When an administrator has [enabled llm-d](../admin/installation.html#llm-d-preview), **LLM Serving** shows two panes: **Default** for the models described above, and **llm-d**. The two panes list different resources; existing models are not converted.

### Deploy an llm-d Service

1. Open **LLM Serving**, select the **llm-d** pane, and select **Deploy llm-d Service**.
2. On the **Form** tab, fill in:
   - **Name**: the service name. Clients also send it as the `model` in requests. Don't reuse the name of an LLM Serving model or an external model's route ID in the same workspace. If you do, the llm-d service isn't routed and its **Gateway access** stays **Pending**, while a model that already answered under that name may keep answering. Delete or rename one of them.
   - **Model URI**: where the weights come from, for example `hf://Qwen/Qwen3-0.6B`.
   - **Served model name**: the name the model server reports, for example `Qwen/Qwen3-0.6B`.
   - **Replicas**: a fixed number of replicas.
   - **CPU and memory**: requests per replica. If you leave the limits blank, the CPU limit defaults to twice the request and the memory limit matches the request.
   - **GPUs**: the **GPU Type**, from the cluster inventory, and the **GPU Count** per replica, at least 1 for the default runtime.
3. Select **Deploy**.

Use the **YAML** tab for anything the form doesn't cover: CPU-only or custom runtimes, prefill/decode, or multi-node workers. **Deploy** uses the tab that is open. The YAML follows your form changes until you edit it; after that, your YAML draft is kept and form changes no longer update it. **Regenerate from form** replaces the draft with the form fields after you confirm, and you can upload a YAML file. Leave out `metadata.namespace` or set it to the selected workspace. In workspaces with an [enforced security policy](../admin/user_management.html#workspace-security-policy), YAML that requests root (`runAsUser: 0` or `runAsNonRoot: false`) is rejected.

The service gets a gateway endpoint only if its YAML keeps these settings, which the form always produces:

- `spec.model.name` is set;
- `spec.router.scheduler` is present, for example `router: {scheduler: {pool: {}}}`;
- there is no `spec.router.route`, `spec.router.gateway`, `spec.router.ingress`, scheduler pool `ref` or `spec.baseRefs`.

Otherwise, **Gateway access** shows **Not routable** with the reason.

### Check the Status

The list and the detail page show two separate states. A **Ready** workload is not reachable until **Gateway access** is also **Ready**.

| Column | State | Meaning |
|---|---|---|
| **Workload** | **Ready**, **Not ready**, **Unknown** | Whether the model server and scheduler pods are running, from KServe's conditions. |
| | **Pending**, **Preparing**, **Downloading**, **Failed**, **Resource Constrained** | The `storage-initializer` is still downloading the model, or the download failed. **Resource Constrained** means it ran out of memory. The list shows its latest message. |
| **Gateway access** | **Ready** | Agent Gateway has set up the endpoint. Requests succeed once the workload is also **Ready**; until then they return `503`. |
| | **Pending** | KServe hasn't created the scheduler pool yet, Agent Gateway is still setting up the route, or another LLM Serving model or external model route in the workspace uses the same name. |
| | **Not routable** | The service's YAML doesn't meet the requirements above. |
| | **Disabled**, **Not installed** | llm-d access is not enabled on this platform. Ask an administrator. |
| | **Unknown**, **Unreadable**, **Unavailable** | The state couldn't be determined. Refresh, then ask an administrator if it persists. |

Select **View Details** on a row to open the detail page. It has **Overview**, **Conditions**, **Pods**, **Logs** and **Events** tabs. While the model downloads, **Overview** shows a **Model artifact storage** panel with the download progress, source, restarts and failure reason. **Pods** lists each pod's restarts, including init containers, and the reason its last container stopped, such as `OOMKilled`. If the workload stays **Not ready**, check the `storage-initializer` container on the **Logs** tab and the **Events** tab.

`kubectl get llminferenceservice` can show `READY False` with the reason `WaitingForGateway` even when the service answers. KServe's own readiness also waits for a route that prokube doesn't create. Use the two states in the UI instead.

### Call an llm-d Service

When **Gateway access** is **Ready**, the **Overview** tab shows the endpoint and a `curl` example. Use the service **Name** as `model`; the gateway passes the served model name to the model server.

```bash
curl "https://<your-prokube-domain>/svc/ai/<workspace>/models/<service-name>/v1/chat/completions" \
  -H "Authorization: Bearer <api-key>" \
  -H "Content-Type: application/json" \
  -d '{"model":"<service-name>","messages":[{"role":"user","content":"Hello"}],"stream":true}'
```

Create the key on [API Keys](../platform/api_keys.html) with **All local AI models**, or with **All AI models** or **Full workspace access** in Bearer format. llm-d services are not listed as individual services there, and a key limited to one LLM Serving model can't call them.

### Edit or Delete an llm-d Service

On the detail page, or from the actions menu of a row in the list, select **Edit YAML** to change the service, or **Delete** to remove it. KServe removes the workloads, and Agent Gateway removes the endpoint afterwards, so it can keep answering briefly. Workspace members with read-only access see **View YAML** and can't deploy, edit or delete services.

## Related Pages

- [Agents](agents.html)
- [Agent Gateway](agent_gateway.html)
- [API Keys](../platform/api_keys.html)
- [Model Serving](../mlops/model_serving.html)
- [Serving Autoscaling](../mlops/model_serving_autoscaling.html)
