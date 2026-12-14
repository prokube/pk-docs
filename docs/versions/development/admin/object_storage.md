# Object Storage Administration

From prokube 1.11, new clusters store objects in [SeaweedFS](https://github.com/seaweedfs/seaweedfs), an S3-compatible object store. It backs pipeline artifacts, MLflow artifacts, KServe model storage, and all workspace data buckets. Clusters upgraded from prokube 1.10 or earlier keep MinIO; moving them to SeaweedFS is a separate maintenance operation. MinIO administration is covered in [Operations Runbooks](operations_runbooks.md#minio-administration).

:::: info SeaweedFS documentation
For SeaweedFS internals, `weed` command reference, and upstream operations guidance, use the upstream documentation.

- [SeaweedFS wiki](https://github.com/seaweedfs/seaweedfs/wiki)
- [`weed shell` commands](https://github.com/seaweedfs/seaweedfs/wiki/Weed-Shell)
::::

SeaweedFS runs as the `seaweedfs` Argo CD Application in the `seaweedfs` namespace. Its manifests are under `paas/seaweedfs/` in the cluster's GitOps branch.

## Topology

SeaweedFS runs the same way on every cluster type. One `seaweedfs-all-in-one` Deployment with one replica runs all SeaweedFS server roles in a single process: the master, the volume server, the filer, and the S3 gateway. The filer keeps its metadata, including S3 identities and policies, in an embedded leveldb store on the same volume as the data. The SeaweedFS admin UI runs next to it as `seaweedfs-admin`.

SeaweedFS stores each object once (replication `000`). Durability comes from the volume's StorageClass, which is replicated on prokube clusters with more than one node. The volume survives a node loss, but S3 does not stay available through it:

- after a node failure, Kubernetes reschedules the pod, which takes about 5 minutes until eviction plus up to 6 minutes until the `ReadWriteOnce` volume is detached;
- S3 is also unavailable while the pod restarts during updates and node drains.

Schedule node drains and SeaweedFS updates for times when no pipelines or other workloads write to S3.

## Endpoints

| Scope | Endpoint |
|---|---|
| In-cluster | `http://seaweedfs-s3.seaweedfs.svc.cluster.local:8333` |
| External | `https://s3.<your-prokube-domain>` |

Requests use path-style addressing and SigV4. In-cluster clients use plain HTTP; traffic from pods with a mesh sidecar, such as Labs, is encrypted by the service mesh.

The platform injects the in-cluster endpoint into workloads as `AWS_ENDPOINT_URL` (a full URL) and `S3_ENDPOINT` (`host:port`, without a scheme). Prefer those variables over hardcoded hostnames.

The external hostname serves the S3 API only; users browse buckets in the prokube [Object Storage browser](../platform/file_storage.md#file-storage-browser), and administrators have the [Admin UI](#admin-ui). The DNS record for `s3.<your-prokube-domain>` and its TLS certificate are set up during installation, see [Installation Planning](installation.md).

## Credentials and IAM

Platform admin credentials are in the `seaweedfs-s3-secret` Secret in the `seaweedfs` namespace, keys `admin_access_key_id` and `admin_secret_access_key`. The installation creates them; the same Secret also holds the gateway's identity and STS configuration.

Workloads and the Object Storage browser reach buckets through two separate access paths:

![Diagram: workloads such as Labs, pipelines, and model serving use the static key in the s3creds Secret; the key belongs to the workspace's IAM user, and its pk-s3 IAM group memberships decide bucket access. The Object Storage browser exchanges the user's login token through STS for temporary credentials of the pkui-s3-browser role; the pk:s3 roles in the login token decide bucket access.](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/diagrams/admin/object-storage-access-paths-compact.svg)

The [user-management-operator](user_management.md) uses the admin credentials to provision per-workspace access:

- one IAM user per workspace;
- two IAM groups per workspace, `pk-s3-edit-<workspace>` and `pk-s3-view-<workspace>`, each with an attached managed policy of the same name that holds its access rules;
- the workspace buckets `<workspace>-data` and `<workspace>-mlpipeline`;
- the `s3creds` Secret in the workspace namespace with `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`.

Workspace owners and edit contributors can read `s3creds`, and Labs, pipeline steps, and model-serving workloads use it. The edit policy also grants every workspace read and write access to the shared `mlpipeline` bucket, so objects stored there are not isolated between workspaces. When a user becomes a contributor to another workspace, the operator adds the user's own workspace user to that workspace's group.

The IAM user list also contains platform identities. Do not change or delete them:

- `prokubeAdmin`, the admin identity behind the platform admin credentials;
- the users for Kubeflow Pipelines and MLflow, in the groups `ml-pipeline-minio-policy` and `mlflow-minio-policy`. The operator maintains them and writes their keys into the `s3creds` Secret in the `kubeflow` namespace and the `mlflow-minio-artifact` Secret in the `mlflow` namespace;
- `substrate`, which stores Sandbox snapshots in the `ate-snapshots` bucket, if Sandboxes are installed.

:::: warning The operator owns the `pk-s3-` prefix
On every reconcile, the operator makes sure a user is a member of exactly the intended `pk-s3-*` groups and that each group's policy matches the template. Hand edits inside that prefix are reverted. Groups, users, and policies you create outside the prefix are never touched, which is the supported way to grant additional, manually managed access.
::::

The prokube [Object Storage browser](../platform/file_storage.md#file-storage-browser) does not use `s3creds`. It exchanges the user's login token for temporary credentials through the gateway's STS endpoint (`AssumeRoleWithWebIdentity`, role `pkui-s3-browser`). The operator maintains that role's `pkui-s3-browser` policy. Access depends on the roles in the user's login token, not on IAM group membership:

- `pk:s3:edit:<workspace>` and `pk:s3:view:<workspace>` give the same bucket access as the workspace's edit and view policies;
- the Keycloak realm role `pk:s3:admin` gives full access to all buckets, including creating and deleting them. No user or group has it by default. Assign it in Keycloak to the administrators who manage buckets in the browser; it takes effect at their next login.

Inspect users, groups, and policies with any IAM client. The examples use the admin credentials and the external endpoint:

```bash
export AWS_ACCESS_KEY_ID=$(kubectl get secret seaweedfs-s3-secret -n seaweedfs \
  -o jsonpath='{.data.admin_access_key_id}' | base64 -d)
export AWS_SECRET_ACCESS_KEY=$(kubectl get secret seaweedfs-s3-secret -n seaweedfs \
  -o jsonpath='{.data.admin_secret_access_key}' | base64 -d)
export AWS_DEFAULT_REGION=us-east-1
export S3_URL=https://s3.<your-prokube-domain>

aws --endpoint-url "$S3_URL" iam list-users
aws --endpoint-url "$S3_URL" iam get-group --group-name pk-s3-edit-<workspace>
aws --endpoint-url "$S3_URL" iam list-attached-group-policies \
  --group-name pk-s3-edit-<workspace>
```

The `aws s3` and `aws s3api` commands on this page also need path-style addressing. Set it with `aws configure set default.s3.addressing_style path`, which writes to the default profile in `~/.aws/config`.

To work without the external hostname, port-forward the gateway and use `http://localhost:8333` instead:

```bash
kubectl port-forward -n seaweedfs svc/seaweedfs-s3 8333:8333
```

### Dedicated Credentials for a Service

For a workload that must not use the shared workspace credentials, give it its own user and group outside the `pk-s3-` prefix. Use only letters, digits, hyphens, and underscores in group and policy names:

```bash
aws --endpoint-url "$S3_URL" iam create-group --group-name my-service-rw
aws --endpoint-url "$S3_URL" iam put-group-policy \
  --group-name my-service-rw --policy-name my-service-rw \
  --policy-document file://policy.json
aws --endpoint-url "$S3_URL" iam create-user --user-name my-service
aws --endpoint-url "$S3_URL" iam add-user-to-group \
  --user-name my-service --group-name my-service-rw
aws --endpoint-url "$S3_URL" iam create-access-key --user-name my-service
```

Store the returned secret access key immediately; it cannot be retrieved again. Credentials created this way are not managed by the platform, so rotation and deletion are your responsibility. The object-store backup does not include them, see [Backup](#backup).

## Cluster Administration

Cluster-level tasks use `weed shell` in the SeaweedFS pod, interactively or with a command piped in:

```bash
kubectl exec -it -n seaweedfs deploy/seaweedfs-all-in-one -- weed shell
echo 's3.bucket.list' | kubectl exec -i -n seaweedfs deploy/seaweedfs-all-in-one -- weed shell
```

| Task | Command |
|---|---|
| List buckets | `s3.bucket.list` |
| Set a bucket quota | `s3.bucket.quota -name=example-bucket -op=set -sizeMB=1024` |
| Remove a bucket quota | `s3.bucket.quota -name=example-bucket -op=remove` |
| Check quotas immediately | `s3.bucket.quota.enforce -apply` |
| Clean up aborted multipart uploads | `s3.clean.uploads -timeAgo 24h` |
| Reclaim space from deleted objects | `lock; volume.vacuum -garbageThreshold=0.1; unlock` |
| Show volume usage | `volume.list` |
| Show usage per bucket path | `fs.du /buckets` |

Give shared or user-facing buckets a quota so one bucket cannot fill cluster storage. The S3 gateway checks bucket sizes every minute: a bucket over its quota becomes read-only, and writes fail with `AccessDenied`. Deletes still work, and the bucket becomes writable again at the first check after it drops below the quota.

Object expiration uses the S3 bucket lifecycle API, which is useful for pipeline artifacts and other data with a known retention period:

```bash
aws --endpoint-url "$S3_URL" s3api put-bucket-lifecycle-configuration \
  --bucket example-bucket --lifecycle-configuration file://lifecycle.json
```

## Admin UI

The SeaweedFS admin UI is available at `https://<your-prokube-domain>/seaweedfs/`. After the platform login, it asks for the credentials in the `seaweedfs-admin-secret` Secret:

```bash
kubectl get secret seaweedfs-admin-secret -n seaweedfs -o jsonpath='{.data.username}' | base64 -d; echo
kubectl get secret seaweedfs-admin-secret -n seaweedfs -o jsonpath='{.data.password}' | base64 -d; echo
```

Without the ingress, port-forward the UI and open `http://localhost:12535/seaweedfs/`:

```bash
kubectl port-forward -n seaweedfs svc/seaweedfs-admin 12535:12535
```

The UI shows cluster topology, volumes, and bucket usage, and it has full write access: it can create and delete buckets, change quotas, users, groups, and policies, and browse the contents of every bucket. The operator reverts changes inside the `pk-s3-` prefix, but it does not restore deleted buckets or data.

Every user who is signed in to the platform reaches the login form, so these credentials are the only protection of the admin UI. Share them only with storage administrators.

## Storage Sizing

SeaweedFS stores all data on one PersistentVolumeClaim, `seaweedfs-all-in-one-data`, 50Gi by default, provisioned by the cluster's default StorageClass. Capacity and throughput are bounded by that volume and the one pod.

Size the volume before onboarding users, and back up before resizing it. Change its size in the SeaweedFS manifests in the cluster's GitOps branch rather than only in the cluster, so that Argo CD keeps it. Growing works only if the StorageClass allows volume expansion, see [Storage Administration](storage.md); shrinking requires copying the data onto a new volume.

Every bucket pre-allocates SeaweedFS volumes on its first write. Volumes are sparse and are 1 GB each at most; the store stops growing when the disk reaches its minimum free space. Check both limits: free volume slots (`free:` in the first line of `volume.list`) and free disk space:

```bash
echo 'volume.list' | kubectl exec -i -n seaweedfs deploy/seaweedfs-all-in-one -- weed shell | head -1
kubectl exec -n seaweedfs deploy/seaweedfs-all-in-one -- df -h /data
```

Buckets of deleted workspaces are kept as `archive-*` buckets and keep using space until you delete them, see [Delete a Workspace](user_management.md#delete-a-workspace).

## Monitoring

SeaweedFS ships ServiceMonitors for the server and the admin UI, and a SeaweedFS Grafana dashboard. The **Storage: S3** row of the prokube cluster overview dashboard graphs bucket sizes and volume-server disk usage. Platform alert rules cover component availability, volume-server free space at 25%, 10%, and 2%, disk errors, and the S3 gateway 5xx rate. See [Observability](../platform/observability.md).

## Backup

The `s3-backup` module backs up the object store with an rclone CronJob. It syncs the live S3 endpoint into the external backup store under the `s3` prefix: a full mirror in `live/`, and older copies of changed or deleted objects in `old-versions/<timestamp>/`, kept for 7 days. Because the copy happens through the S3 API, volume snapshots are not required. See [Backup and Restore](backup_restore.md).

The backup copies objects only, not S3 users, groups, policies, or access keys. After a restore into an empty store, restart the user-management-operator, which recreates the Kubeflow Pipelines and MLflow credentials. Then have it reconcile every workspace, which recreates the `pk-s3-*` identities and writes new keys into each workspace's `s3creds`:

```bash
kubectl rollout restart deployment pk-user-management-operator -n ops
kubectl annotate profiles --all user-management-operator.prokube.ai/reconcile=true --overwrite
```

Then restart workloads that use `s3creds`. Record identities you created yourself, such as [dedicated service credentials](#dedicated-credentials-for-a-service), so that you can recreate them.

## Troubleshooting

| Symptom | Check |
|---|---|
| Invalid access key | Reconcile the workspace with `kubectl annotate profile <workspace> user-management-operator.prokube.ai/reconcile=true`. If the key in `s3creds` is missing or invalid, the operator issues a new one; then restart the workloads that use it. |
| Access denied on some buckets only | The policies of the user's groups; the credentials are valid. |
| Writes fail with `AccessDenied` for every user of a bucket | The bucket is over its quota (`s3.bucket.quota -name=<bucket> -op=get`). |
| `PutObject` fails with `InternalError` | Free disk space and volume slots (`volume.list`). Every bucket pre-allocates volumes, so many buckets on a small volume run out first. |
| Object Storage browser denies access a member should have | Whether the workspace is in the `pkui-s3-browser` policy; see the user-management-operator logs. Bucket creation and buckets outside the user's workspaces need the `pk:s3:admin` realm role. |
| Object Storage browser fails for everyone on a cluster with a private CA | The gateway cannot fetch the login token keys over TLS. Add the label `prokube.ai/inject-certs: enabled` to the `seaweedfs-all-in-one` pod template in the GitOps branch, see [DNS and TLS](installation.md#dns-and-tls). |
| Large upload fails | Use a multipart-capable client (`aws s3 cp`, `rclone`, `boto3` `upload_file`, `s3fs`). For `413` responses, see [Large Uploads and 413 Errors](operations_runbooks.md#large-uploads-and-413-errors). |
| Out of space | Delete unneeded `archive-*` buckets, run `volume.vacuum` and `s3.clean.uploads`, expire old objects with lifecycle rules, or grow the volume. |

To check the SeaweedFS pods and logs:

```bash
kubectl get pods -n seaweedfs
kubectl logs -n seaweedfs deploy/seaweedfs-all-in-one
```

## Pipeline Artifact URIs

Kubeflow Pipelines artifact URIs use the `minio://` scheme on SeaweedFS too, for example `minio://<workspace>-mlpipeline/...`. The scheme selects the store configured for the workspace's pipelines, which is SeaweedFS; it does not mean the object is in MinIO.

## Related Pages

- [File Storage](../platform/file_storage.md)
- [Storage Administration](storage.md)
- [Backup and Restore](backup_restore.md)
- [User Management](user_management.md)
