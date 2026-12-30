# Workflow Administration

[Workflows](../agentops/workflows.html) run on [Temporal](https://docs.temporal.io/). One Temporal server in the Kubernetes namespace `temporal` serves the platform. Each workspace has its own [Temporal namespace](https://docs.temporal.io/namespaces) with the same name, which is created and deleted together with the workspace. Deleting a workspace deletes all its workflow runs.

## Access

| Who | Access |
|---|---|
| Workspace editors | Start, end, and read runs of the workspace |
| Workspace viewers | Read runs of the workspace |
| Platform administrators | Full access to all Temporal namespaces |
| People on their own computer | The same as in the prokube UI, after `pk auth login`. This needs [Sandboxes](./sandboxes.html) to be installed. |
| Pods with the label `access-temporal: "true"` | Work on, start, and end runs of their own workspace. Temporal can't be reached with their tokens from outside the cluster. |

Someone who was just added to a workspace has to sign out and in again before the **Workflows** page shows its runs. Someone who was removed loses access to the page at once, and on their own computer within a few minutes.

Anyone who can change Deployments in a workspace can change what its workflows do. For a process that only reviewed changes should reach, use a separate workspace that is deployed through GitOps, and give people the viewer role there. The account that owns the workspace always has full access, too, so let a platform administrator or a technical account own it.

## Backups

The PostgreSQL database `temporal-postgres` in the namespace `temporal` holds the state of all runs. Its backups are off by default. Turn them on before a workspace runs a process that must not be lost, and include the database in your [backup plan](./backup_restore.html).

## Monitoring

The dashboard **Temporal Server Metrics** in Grafana shows the state of the Temporal server. Prometheus raises two alerts:

| Alert | Meaning |
|---|---|
| `TemporalDatabaseErrors` | Temporal can't use its database, for example because the disk is full. All runs stand still. |
| `TemporalUnavailable` | Workers and people get errors from Temporal. |

In both cases, runs continue where they stopped once the cause is fixed. Alerts reach people only if [Alertmanager](./operations_runbooks.html#alertmanager) has a receiver.

Finished runs stay in the database for 30 days. Watch its disk when workspaces start thousands of runs a day.

## Related Pages

- [Workflows](../agentops/workflows.html)
- [User Management](./user_management.html)
- [Backup and Restore](./backup_restore.html)
