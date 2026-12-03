# File Storage

File storage covers persistent files used by Labs, pipelines, model serving, and other workspace workloads. In prokube, shared files are usually stored in S3-compatible storage, while Lab home directories and mounted data volumes use Kubernetes PersistentVolumeClaims (PVCs).

Use S3-compatible storage for data that moves between tools. Use PVC-backed storage when a workload needs a mounted filesystem path.

:::: info SeaweedFS documentation
prokube clusters use SeaweedFS for S3-compatible storage. For S3 client reference and store internals that are not specific to prokube, use the upstream documentation.

- [SeaweedFS wiki](https://github.com/seaweedfs/seaweedfs/wiki)
::::

## Object Storage Browser {#file-storage-browser}

Open **Object Storage** in the prokube sidebar to inspect and manage S3-compatible buckets and objects. The browser uses your platform session and shows only storage you are allowed to access.

The browser is intended for routine interactive file operations. Use it to browse buckets and folders, find files, upload or download data, and inspect object metadata. It also covers path copying and simple organization tasks such as creating folders, moving objects, deleting objects, and generating temporary share links.

If you are already working in a notebook, the [JupyterLab S3 browser](../labs/jupyterlab.md#file-storage-in-jupyterlab) provides similar access from the JupyterLab sidebar.

![Object Storage upload](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/platform/file-storage/object-storage-upload.png)

::: tip Large transfers
For large transfers, repeatable commands, or automation, use a Lab terminal with `rclone` or another S3-compatible client.
:::

### Get S3 Paths

Many prokube workflows expect S3-compatible file paths in this form.

```text
s3://<bucket>/<path>/<object>
```

Use these paths as stable references to data, independent of the tool that created or consumes it. Copy paths from the Object Storage browser when possible. This avoids mistakes in bucket names, prefixes, and model artifact locations.

![Object Storage object actions](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/platform/file-storage/object-storage-object-actions.png)

### Create and Delete Buckets

Platform administrators (Keycloak role `realm-admin` by default) can create and delete buckets on the **Object Storage** page. The storage service must also allow the operation for your account: on SeaweedFS, this needs the Keycloak realm role `pk:s3:admin`, which no user has by default. See [Credentials and IAM](../admin/object_storage.md#credentials-and-iam).

To create a bucket:

1. Select the plus button **Create bucket** beside the bucket list.
2. Enter a **Bucket name**: 3 to 63 lowercase letters, numbers, dots, or hyphens, starting and ending with a letter or number. Consecutive dots and names formatted as an IP address are not allowed.
3. Select **Create Bucket**. The new bucket opens in the browser.

Creating a bucket doesn't change workspace access policies. Configure them separately if a workspace needs the bucket.

![Create Bucket dialog with the required bucket name](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/platform/file-storage/object-storage-create-bucket-framed.png)

To delete a bucket:

1. Select the bucket, then select **Delete Bucket** in the toolbar.
2. Type the bucket name to confirm, then select **Delete Bucket**.

::: warning Only empty buckets can be deleted
Delete the bucket's contents first. Bulk **Delete** removes the selected files but not folder contents; delete folders separately. Bucket deletion cannot be undone.
:::

## Access S3-Backed Files

The examples in this section use the S3 configuration available in prokube-maintained Lab images. The same tools can be used outside Labs, but external clients may require explicit endpoint and credential configuration. See [External S3 Clients](#external-s3-clients).

For more complete examples, see the [`prokube/examples/storage/s3`](https://github.com/prokube/examples/tree/main/storage/s3) examples. Labs can use S3-backed file storage through UI extensions, Python libraries, command-line tools, and S3-compatible SDKs.

::: tip
JupyterLab images can also include an S3 browser extension in the JupyterLab sidebar.
See [JupyterLab](../labs/jupyterlab.md#file-storage-in-jupyterlab).
:::

### CLI
The prokube-maintained `pk-*` notebook images include `rclone` with a preconfigured `s3` remote when workspace file-storage configuration is available.

```bash
rclone lsd s3:
rclone copy local-file s3:my-bucket/path/
rclone copy s3:my-bucket/path/file ./file
```

The `s3` remote works with any S3-compatible backend. `minio` remains an alias of `s3:`, so existing `minio:` commands keep working.


### Python
Python clients can use the S3-compatible API with `s3fs`.

```python
import s3fs

s3 = s3fs.S3FileSystem()

with s3.open("my-bucket/path/file.txt", "rb") as f:
    print(f.read())
```

Use pandas with an `s3://` path.

```python
import pandas as pd

df = pd.read_parquet("s3://my-bucket/path/data.parquet")
csv = pd.read_csv("s3://my-bucket/path/data.csv")
```


### R
R clients can use S3-compatible libraries such as `aws.s3`. In a managed RStudio Lab, credentials are usually provided by the workspace configuration.

```r
library(aws.s3)
library(readr)

bucket <- "my-bucket"
key <- "path/data.csv"

obj <- get_object(
  object = key,
  bucket = bucket,
  use_https = FALSE, # Internal cluster endpoint only; use TRUE for external endpoints.
  region = ""
)
df <- read_csv(rawToChar(obj))
```



## External S3 Clients

Some workflows need access from outside the cluster, for example from a local development machine or external automation. The S3 API is exposed under its own hostname.

```text
https://s3.<your-prokube-domain>
```

External S3 clients need these settings:
- endpoint URL;
- access key ID;
- secret access key.

Use the credentials from the `s3creds` Secret in your workspace namespace, the same pair your Labs and pipelines use, see [Where Do My S3 Credentials Come From?](#where-do-my-s3-credentials-come-from). If you need separate credentials for a third party or an external system, ask your administrator to create a dedicated S3 user. Store secret keys in a password manager or secret store and do not commit them to notebooks, repositories, pipeline definitions, or container images.

On clusters that run MinIO, the hostname is `https://minio.<your-prokube-domain>`, and the MinIO Console under `https://<your-prokube-domain>/minio/` can create personal access keys if your deployment exposes it. Ask your administrator which store your cluster uses.

**Example:** Configure `s3fs` explicitly for external access.

```python
import getpass
import s3fs

AWS_ENDPOINT_URL = "https://s3.<your-prokube-domain>"
AWS_ACCESS_KEY_ID = "<access-key-id>"
AWS_SECRET_ACCESS_KEY = getpass.getpass("S3 secret access key: ")

s3 = s3fs.S3FileSystem(
    key=AWS_ACCESS_KEY_ID,
    secret=AWS_SECRET_ACCESS_KEY,
    endpoint_url=AWS_ENDPOINT_URL,
)
```

## Access S3-Backed Files from Workloads

Labs and model-serving workloads usually receive S3-compatible file-storage configuration automatically. Other Kubernetes workloads, such as custom pods, Katib trials, PyTorchJobs, or pipeline components, may need the workspace `s3creds` secret injected explicitly.

For a plain pod or training-job manifest, inject only the keys the workload needs.

```yaml
env:
  - name: AWS_ACCESS_KEY_ID
    valueFrom:
      secretKeyRef:
        name: s3creds
        key: AWS_ACCESS_KEY_ID
  - name: AWS_SECRET_ACCESS_KEY
    valueFrom:
      secretKeyRef:
        name: s3creds
        key: AWS_SECRET_ACCESS_KEY
```

For Kubeflow Pipelines, use `kfp-kubernetes` instead of embedding credentials in pipeline code or compiled YAML. See [Use Secrets in Components](../mlops/pipelines.md#use-secrets-in-components).

## Local PVC-Based File Storage

Labs and some Kubernetes workloads use PVC-backed file storage when they need mounted filesystem paths. In default Lab images, the most important PVC-backed path is the Lab home directory, usually `/home/jovyan`. Files stored there survive Lab restarts and can be reused when a Lab is recreated with the same volume.

Use PVC-backed storage for:

- notebooks, source code, and cloned repositories;
- user-installed packages and project environments;
- local configuration files that should survive Lab restarts;
- working directories, caches, or tools that expect a filesystem path;
- additional data volumes mounted into Labs or workload pods.

PVC behavior depends on the StorageClass used by the deployment. Confirm these properties before treating a PVC as shared or durable storage:

- access mode, such as `ReadWriteOnce` or `ReadWriteMany`;
- volume expansion support;
- snapshot and backup support;
- reclaim policy;
- node-local versus replicated behavior;
- expected latency and throughput for the workload.

Do not use the same PVC from multiple running Labs at the same time unless your administrator has explicitly designed the storage setup for that pattern. For datasets, model artifacts, pipeline outputs, or files that multiple workloads need to read, copy the data to S3-compatible file storage instead.

For shared Lab persistence rules, see [Using Labs](../labs/index.md#persistence-and-package-installation). For administrator-level StorageClass and PVC operations, see [Storage Administration](../admin/storage.md).

## Security and Access Control

::: warning Storage access is workspace-scoped
S3-backed file storage access depends on the workspace and your permissions. A bucket visible in one workspace or tool may not be visible in another.

PVC-backed storage access depends on namespace permissions and the volumes mounted into a workload. Users with sufficient workspace access may be able to inspect Kubernetes resources or access mounted data.
:::

Availability, retention, backups, lifecycle policies, and storage redundancy depend on the deployment. Do not assume file storage is a permanent archive unless your administrator has documented the retention and backup policy for your workspace.

::: info Follow these rules:
- use workspace or service credentials for shared workloads instead of personal credentials;
- avoid storing broad cloud, registry, or administrator credentials in shared buckets or mounted volumes;
- treat temporary share links as bearer-access links and share them only with intended recipients;
- remove old exports, model artifacts, and intermediate data when they are no longer needed;
- prefer S3-compatible file storage over PVC-backed storage for large datasets and artifacts that multiple workloads need to read.
:::

## FAQ

### When Should I Use Each Backend?

| Backend | Use it for | Important limits |
|---|---|---|
| S3-compatible file storage | Datasets, model artifacts, pipeline outputs, MLflow artifacts, shared files, and data that must be read by multiple workloads. | Not a POSIX filesystem. Applications interact with it through S3 APIs, `s3://` paths, SDKs, or compatible tools. |
| PVC-backed filesystem storage | Lab home directories, notebooks, source code, user-installed packages, local configuration, caches, and workloads that require mounted filesystem paths. | Access modes, expansion, snapshots, and performance depend on the installed StorageClass. Many PVCs are `ReadWriteOnce`, so concurrent mounts can be limited. |

For shared artifacts and platform handoffs, prefer S3-compatible file storage. For interactive work or software that expects local filesystem semantics, use PVC-backed storage.

### Where Can I Find S3 Examples?

The public [`prokube/examples`](https://github.com/prokube/examples) repository contains S3-backed file storage examples for Python notebooks and RStudio. Managed Labs clone this repository into `~/examples` by default. If it is missing, clone it into your Lab home directory.

```bash
git clone https://github.com/prokube/examples.git ~/examples
```

| Example | Use it for |
|---|---|
| `~/examples/storage/s3/python/s3_access.ipynb` | Writing and reading the Iris dataset from S3-compatible file storage with `s3fs`. Set the bucket name at the top of the notebook. |
| `~/examples/storage/s3/r/s3_access.R` | Writing and reading the Iris dataset from RStudio with `aws.s3`. Set the bucket name at the top of the script. |

The R example uses `use_https = FALSE` for the preconfigured in-cluster S3 endpoint, where traffic is protected by the platform. Do not use that setting for external S3 endpoints.

### Where Do My S3 Credentials Come From?

prokube provisions one S3 user per workspace and writes its access key into the `s3creds` Secret in your workspace namespace. Labs, pipeline steps, and model-serving workloads read it automatically; external clients use the same pair.

```bash
kubectl get secret s3creds -n <your-workspace> \
  -o jsonpath='{.data.AWS_ACCESS_KEY_ID}' | base64 -d; echo
kubectl get secret s3creds -n <your-workspace> \
  -o jsonpath='{.data.AWS_SECRET_ACCESS_KEY}' | base64 -d; echo
```

Bucket policies are not exposed to users. Platform administrators can [create and delete buckets](#create-and-delete-buckets) in the Object Storage browser. Ask your administrator for access to a bucket outside your workspace.

## Troubleshooting

| Symptom | Check |
|---|---|
| Bucket is not visible | Confirm that the selected workspace or user has access to the bucket. |
| Upload fails | Check file size limits, available storage, and whether the bucket policy allows writes. For large files, use a Lab terminal, `rclone`, or another S3-compatible client instead of the browser upload path. |
| Pipeline cannot read a file | Verify the exact `s3://` path and the workspace credentials used by the pipeline pod. |
| Katib, PyTorchJob, or a custom pod cannot read S3-backed files | Inject the workspace `s3creds` secret into the workload container and verify the S3 client uses those environment variables. |
| Model serving cannot load a model | Verify the storage URI, model artifact layout, and KServe storage credentials. See [Model Serving](../mlops/model_serving.md#s3-compatible-storage). |
| DuckDB cannot read a file | Load the `httpfs` extension, use `s3://` paths, and confirm DuckDB can discover or is explicitly given the S3 credentials. |
| External client returns authentication errors | Check endpoint URL, access key, secret key, and whether the credential has permission for the bucket. |
| A file disappears after Lab recreation | Confirm the file was stored under a mounted home or data volume, not in the container filesystem. |
| PVC remains pending | Check StorageClass name, provisioner health, capacity, allowed topology, and quota. Ask an administrator if you do not manage cluster storage. |
| Lab cannot attach a volume | Another running pod may still be using a `ReadWriteOnce` volume on another node, or the cluster may have a stale volume attachment. Stop other Labs using the volume and contact an administrator if it does not clear. |

## Related Pages

- [Labs](../labs/index.md)
- [JupyterLab](../labs/jupyterlab.md)
- [Pipelines](../mlops/pipelines.md)
- [MLflow](../mlops/mlflow.md)
- [Model Serving](../mlops/model_serving.md)
- [Storage Administration](../admin/storage.md)
- [Object Storage Administration](../admin/object_storage.md)
