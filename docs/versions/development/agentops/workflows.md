# Workflows

prokube runs workflows on [Temporal](https://temporal.io/). A workflow is a process written in code that can take minutes or months. Temporal records every finished step, so a run continues where it was after a crash or a restart.

Workflows are an optional platform component. If **Workflows** is missing under **AgentOps** in the sidebar, ask your platform administrator to install it or to show it in [Platform Settings](../admin/platform_settings.html).

::: info Temporal documentation
Upstream references:

- [Temporal documentation](https://docs.temporal.io/)
- [Temporal Python SDK](https://docs.temporal.io/develop/python)
- [Temporal Web UI](https://docs.temporal.io/web-ui)
:::

This page covers the prokube-specific parts: running your workflow code in a workspace, signing in to Temporal, and the **Workflows** page. For writing workflows, use the upstream documentation.

## When to Use Workflows

Agents, Pipelines, and Workflows all run several steps. They differ in who decides on the next step and how long a run can wait:

| Use | When |
|---|---|
| Workflows | Your code decides on the next step. The process calls agents, tools, and other systems, and may wait days for an answer. |
| [Agents](agents.html) | The model decides on the next step, as in a conversation or an open-ended task. |
| [Pipelines](../mlops/pipelines.html) | The steps process data or train models, and run through without waiting for anything outside. |

Workflows do not replace agents. For a process that needs both, create the agent on the **Agents** page and call it from a workflow step. kagent runs the agent. Temporal repeats the step if it fails and keeps the answer.

## Core Concepts

- A **workflow** defines the order of the steps and what to wait for.
- An **activity** is one step, such as a call to an agent. Temporal repeats it if it fails, so running it twice must do no harm.
- A **worker** is the program that runs your workflows and activities.
- A **task queue** is the name that connects runs with the workers that can execute them.
- A **run** is one execution of a workflow.

## Run the Examples

The [`prokube/examples`](https://github.com/prokube/examples/tree/main/workflows) repository has runnable workflow examples. Managed Labs clone it into `~/examples`. The examples need a Lab with **Run workflows on Temporal** under **Configurations**, which is selected by default.

| Example | Use when |
|---|---|
| [`01-first-workflow`](https://github.com/prokube/examples/tree/main/workflows/01-first-workflow) | You want to start with a small process, first with your Lab as the worker and then with a Deployment. |
| [`02-agent-and-tool`](https://github.com/prokube/examples/tree/main/workflows/02-agent-and-tool) | You want to call a kagent agent and an MCP tool from a workflow. |
| [`03-wait-for-delivery`](https://github.com/prokube/examples/tree/main/workflows/03-wait-for-delivery) | You want to wait for something outside the workflow, test a workflow, or change it while runs are open. |

[`workflows.ipynb`](https://github.com/prokube/examples/blob/main/workflows/workflows.ipynb) runs all three from a notebook.

## Deploy a Worker

A worker in a Lab is good for developing, but it stops with the Lab. Use a Deployment for workflows that others depend on.

Open **Workflows** under **AgentOps**, select the workspace, and choose **Workers** → **Create worker**. Enter a name and the image that contains your workflow code. Take passwords and API keys from a [Kubernetes Secret](../platform/kubernetes.html#kubernetes-secrets).

![Create worker dialog with name, image, registry credentials, command, and an environment variable from a Secret](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/workflows/create-worker.png)

You can also deploy workers with `kubectl` or GitOps. The Deployment needs this Pod label:

```yaml
spec:
  template:
    metadata:
      labels:
        access-temporal: "true"
```

Pods with the label can sign in to Temporal as their ServiceAccount, without an API key. prokube sets `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, and `TEMPORAL_TOKEN_FILE` for them. The token in the file expires after an hour and Kubernetes renews it, so long-running programs have to read it again. [`connect.py`](https://github.com/prokube/examples/blob/main/workflows/01-first-workflow/connect.py) in the examples does this. The same label works for a service that only starts runs. It also appears under **Workers**, as **Not connected**, which you can ignore.

Deleting a worker does not end its runs. They wait until another worker listens on their task queue.

## Start and Follow Runs

**Runs** lists the runs of the workspace. Choose **Start run** to start one by hand, for example for a test. Applications start runs with a Temporal SDK, as `start.py` in the examples does.

![Runs of a workspace with their status, task queue, and duration, and a notice about a task queue without a worker](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/workflows/runs.png)

Open a run to see its **Timeline**. Select a step for its input, result, and errors.

![Timeline of a run in which an agent reads a support request, three tools run at the same time, and the agent drafts the answer](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/workflows/run-timeline.png)

If a run does not continue:

- **Stuck**: the workflow code itself fails. Fix it and update the worker. The run then continues where it stopped.
- **No worker is ready for the task queue**: check under **Workers** that a worker is ready and listens on this task queue.

To end a run, use **Request cancellation**, which lets the workflow finish or undo its current step. **Terminate** stops the run at once, without any cleanup. A run that is stuck or has no worker does not react to a cancellation request until that is fixed.

Everything else, such as schedules and the full event history, is in Temporal's own UI. **Open in Temporal** leads there.

## Change a Workflow

Open runs continue with the new code as soon as you update the worker, so the code must fit what these runs have already done. If you add, remove, or reorder steps, follow Temporal's guide to [versioning](https://docs.temporal.io/develop/python/workflows/versioning). The example `03-wait-for-delivery` shows how to check open runs before you deploy.

## Access and Retention

Workspace owners and editors can start and end runs and manage workers. Viewers can see both. A workflow acts with the permissions of its worker's ServiceAccount, not of the person who started the run. Workers use the workspace's `default` ServiceAccount unless you enter another one under **Pods and resources**. Use a separate one for a workflow that needs permissions of its own.

Runs and their inputs and results can be read by every member of the workspace, so do not pass passwords or API keys as inputs or results. By default, finished runs are deleted after 30 days, so store results that you need for longer somewhere else.

## Related Pages

- [Agents](agents.html)
- [MCP Servers](mcp_servers.html)
- [Pipelines](../mlops/pipelines.html)
- [Labs](../labs/index.html)
- [Kubernetes Resources](../platform/kubernetes.html)
- [Workflow Administration](../admin/workflows.html)
