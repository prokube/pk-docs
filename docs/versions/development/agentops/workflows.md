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

An [agent](agents.html) can also follow fixed steps: put them in a script and let the agent run it. Agents can pause for an approval, too. For many processes that is enough, and simpler.

Use a workflow when the process needs one of these:

| The process must | Agent | Workflow |
|---|---|---|
| **Continue after a crash** | The answer in progress is lost. You start it again, and steps that were already done may run twice. | Every finished step is recorded. The run continues with the next one. |
| **Repeat failed steps by fixed rules** | The model or your script decides whether to try again, and only while the agent is working. | You set the time limit and the retries of each step. Temporal repeats only this step, for days if necessary. |
| **Wait for days or weeks** | An agent can pause for a person's approval, but not for a date or another system. Its session ends after seven days without activity. | A run waits for a date, a person, or another system, and can act when a deadline passes. |

Many processes need both. Let the workflow control the order and call an agent for the steps that need judgment, such as reading an email.

For steps that process data or train models and never wait for anything outside, use [Pipelines](../mlops/pipelines.html).

## Core Concepts

- The **server** records every run and hands out the work. It is part of prokube, and each workspace has its own area on it. It never runs your code.
- A **worker** is your program. It asks the server for work and runs your code. If no worker runs, nothing is lost: the runs wait.
- Your code consists of a **workflow** and its **activities**. The workflow defines the order of the steps and what to wait for. An activity is one step, such as a call to an agent. Temporal repeats it if it fails, so running it twice must do no harm.

A **task queue** is the name that connects runs with their worker. If two workers use the same name, they share the work.

### Where the Worker Runs

| Where | Use it for | You need |
|---|---|---|
| Your laptop | Writing and testing a workflow on its own | [Temporal's local server](https://docs.temporal.io/cli/command-reference/server#start-dev). prokube's server can't be reached from outside the cluster. |
| A [Lab](../labs/index.html) | Developing with the agents and tools of your workspace | A Lab with **Run workflows on Temporal** under **Configurations**, which is selected by default |
| A Deployment | Production, and everything others depend on | An image with your code, see [Deploy a Worker](#deploy-a-worker) |

## Quick Start

You write two files. `activities.py` contains the steps:

```python
from temporalio import activity


@activity.defn
async def check_stock(item: str) -> int:
    return 3


@activity.defn
async def place_order(item: str) -> str:
    return f"ordered {item}"
```

`workflows.py` contains the process:

```python
import asyncio
from datetime import timedelta

from temporalio import workflow

with workflow.unsafe.imports_passed_through():
    from activities import check_stock, place_order


@workflow.defn
class Reorder:
    @workflow.run
    async def run(self, item: str) -> str:
        limit = timedelta(seconds=10)
        stock = await workflow.execute_activity(
            check_stock, item, start_to_close_timeout=limit
        )
        if stock >= 10:
            return "enough in stock"
        await asyncio.sleep(30)  # can be weeks
        return await workflow.execute_activity(
            place_order, item, start_to_close_timeout=limit
        )
```

The example [`01-first-workflow`](https://github.com/prokube/examples/tree/main/workflows/01-first-workflow) has two such files, and the short programs that sign in, run the worker, and start a run. Managed Labs clone it into `~/examples`. Start the worker in a Lab terminal:

```bash
cd ~/examples/workflows/01-first-workflow
pip install temporalio==1.38.0
python worker.py
```

Start a run in a second terminal, from the same folder:

```bash
python start.py screws
```

The worker shows a long error, because `place_order` in the example fails once on purpose. Stop the worker while a run waits, and start it again. The run finishes, and the stock is not checked twice. You can follow it under **Workflows** → **Runs**.

## More Examples

| Example | Use when |
|---|---|
| [`01-first-workflow`](https://github.com/prokube/examples/tree/main/workflows/01-first-workflow) | You want to start with a small process, first with your Lab as the worker and then with a Deployment. |
| [`02-agent-and-tool`](https://github.com/prokube/examples/tree/main/workflows/02-agent-and-tool) | You want to call a kagent agent and an MCP tool from a workflow. |
| [`03-wait-for-delivery`](https://github.com/prokube/examples/tree/main/workflows/03-wait-for-delivery) | You want to wait for something outside the workflow, test a workflow, or change it while runs are open. |
| [`04-events-from-outside`](https://github.com/prokube/examples/tree/main/workflows/04-events-from-outside) | You want programs outside the cluster to start runs or send them events. |

[`workflows.ipynb`](https://github.com/prokube/examples/blob/main/workflows/workflows.ipynb) runs the first three from a notebook.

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

Pods with the label can sign in to Temporal as their ServiceAccount, without an API key. prokube sets `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, and `TEMPORAL_TOKEN_FILE` for them. The token in the file expires after an hour and Kubernetes renews it, so long-running programs have to read it again. [`connect.py`](https://github.com/prokube/examples/blob/main/workflows/01-first-workflow/connect.py) in the examples does this. The same label works for a program that only starts runs. If it is a Deployment, it also appears under **Workers**, as **Not connected**, which you can ignore.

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

## Receive Events from Outside the Cluster

Many processes start with an event in another system, such as an order in a web shop, or wait for one. Programs outside the cluster can't reach Temporal itself. Put a small web service in between: it receives the event, checks it, and starts a run or sends a [signal](https://docs.temporal.io/develop/python/workflows/message-passing) to one that waits. The example [`04-events-from-outside`](https://github.com/prokube/examples/tree/main/workflows/04-events-from-outside) is a good start.

Deploy the service as a [Knative Service](../mlops/knative.html) with the Pod label `access-temporal: "true"`. prokube then gives it a URL outside the cluster:

```text
https://<your-prokube-domain>/svc/serving/<workspace>/<service-name>
```

Callers outside the cluster need an [API key](../platform/api_keys.html). Create one for each sender, and select only this service. The key gives no access to Temporal, so a sender can do no more than your service offers. For callers inside the cluster, see [Access Notes](../mlops/knative.html#access-notes).

Keep in mind when you write the service:

- **Senders repeat events** if they get no answer. Use something from the event, such as the order number, in the workflow ID, and set `REJECT_DUPLICATE`. Temporal then [refuses a second run](https://docs.temporal.io/workflow-execution/workflowid-runid#workflow-id-reuse-policy) until it deletes the first one, by default 30 days after its end. Signals have no such check: if one run can get several, send an ID with each and let the workflow skip those it knows.
- **The status code tells senders whether to try again.** Use `5xx` if that can help, for example because Temporal can't be reached or the run hasn't started yet, and `4xx` if it can't.
- **Knative stops services that get no requests.** Set [`min-scale`](../mlops/knative.html#scaling) to `1` if events must not wait for a new Pod.
- **Some systems can't send an API key**, for example GitHub webhooks. Put a tool in between that adds it.
- **For a mailbox or a queue** you need no URL and no API key. A Pod with the same label reads it and starts the runs.

## Change a Workflow

Open runs continue with the new code as soon as you update the worker, so the code must fit what these runs have already done. If you add, remove, or reorder steps, follow Temporal's guide to [versioning](https://docs.temporal.io/develop/python/workflows/versioning). The example `03-wait-for-delivery` shows how to check open runs before you deploy.

## Access and Retention

Workspace editors can start and end runs and manage workers. Viewers can see both. A workflow acts with the permissions of its worker's ServiceAccount, not of the person who started the run. Workers use the workspace's `default` ServiceAccount unless you enter another one under **Pods and resources**. Use a separate one for a workflow that needs permissions of its own.

Runs and their inputs and results can be read by every member of the workspace, so do not pass passwords or API keys as inputs or results. By default, finished runs are deleted after 30 days, so store results that you need for longer somewhere else.

## Related Pages

- [Agents](agents.html)
- [MCP Servers](mcp_servers.html)
- [Pipelines](../mlops/pipelines.html)
- [Labs](../labs/index.html)
- [Kubernetes Resources](../platform/kubernetes.html)
- [Workflow Administration](../admin/workflows.html)
