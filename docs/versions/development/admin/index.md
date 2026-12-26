# Admin Documentation

Admin documentation is for people who install and operate a prokube deployment, connect it to organizational infrastructure, or expose custom workloads through the platform. User-facing concepts that apply across Labs, MLOps, and AgentOps are documented under [Foundation](../platform/index.md).

## What Admins Own

- deployment prerequisites such as Kubernetes, DNS, TLS, storage, identity, and registry access;
- workspace, user, group, and network-policy administration;
- external identity-provider and custom application integration;
- capacity-sensitive resources such as storage, GPUs, databases, and file storage;
- backup, restore, upgrade, observability, and incident runbooks.

## Available Pages

| Page | Use it for |
|---|---|
| [Installation Planning](./installation.html) | Planning Kubernetes, DNS, TLS, identity, registry, and storage prerequisites before installation. |
| [User Management](./user_management.html) | Managing users, workspaces, groups, workspace access, and workspace security policy settings. |
| [Platform Settings](./platform_settings.html) | Choosing which features appear in the prokube portal for all users. |
| [Identity Providers](./identity_providers.html) | Connecting external SSO providers to Keycloak and troubleshooting login/group mapping. |
| [Network Policies](./network_policies.html) | Defining reusable egress profiles and assigning outbound network restrictions to workspaces. |
| [Application Networking](./application_networking.html) | Exposing custom applications through prokube gateways and Istio routing. |
| [Application Authentication](./application_authentication.html) | Choosing gateway authentication or direct OIDC for custom applications. |
| [External Models](./external_models.html) | Connecting centrally managed model providers and granting individual models to workspaces. |
| [LLM Usage and Cost](./llm_usage.html) | Platform-wide LLM calls, tokens, and estimated cost by source and workspace; model prices. |
| [Sandboxes](./sandboxes.html) | Sandbox capacity, presets, default network rules, and platform admin access. |
| [Workflows](./workflows.html) | Access to Temporal, backups, and monitoring of workflow runs. |
| [Storage](./storage.html) | Understanding StorageClasses, local storage, replicated storage, and PVC troubleshooting. |
| [Object Storage](./object_storage.html) | Operating the SeaweedFS object store: topology, credentials, buckets, sizing, and troubleshooting. |
| [GPU Administration](./gpu.html) | Operating GPU nodes, NVIDIA GPU Operator, timeslicing, MIG, and GPU monitoring. |
| [Backup and Restore](./backup_restore.html) | Disaster-recovery scope, backup storage, restore expectations, and validation. |
| [Upgrading](./upgrading.html) | Planning release upgrades, GitOps-driven rollout, and post-upgrade validation. |
| [Operations Runbooks](./operations_runbooks.html) | Administrator runbooks for MinIO, Keycloak bootstrap, workspace defaults, and observability operations. |
| [System Status](../platform/system_status.html) | Checking the platform version and edition, backend health, realtime operations, keyless Agent Gateway traffic, and backend metadata; the same page also shows workspace pod quota to all users. |

Platform-wide monitoring is an administrator topic. Use [System Status](../platform/system_status.html) for quick backend health checks. For dashboards, alerts, and log retention, use the deployment's Grafana, Prometheus, Alertmanager, and Loki.
