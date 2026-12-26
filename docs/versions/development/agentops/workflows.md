# Workflows

prokube runs workflows on [Temporal](https://temporal.io/). A workflow is a process written in code that can take minutes or months. It repeats steps that fail, waits for people and other systems, and continues after a crash.

::: info Temporal documentation
Upstream references:

- [Temporal documentation](https://docs.temporal.io/)
- [Quickstarts](https://docs.temporal.io/quickstarts) for Python and other languages
- [Temporal Python SDK](https://docs.temporal.io/develop/python)
- [Temporal Web UI](https://docs.temporal.io/web-ui)
:::

This page covers the prokube-specific parts: running your workflow code in a workspace, signing in to Temporal, and the **Workflows** page. To learn how to write workflows, start with Temporal's [quickstart](https://docs.temporal.io/develop/python/set-up-your-local-python).

## When to Use Workflows

Many processes with fixed steps don't need a workflow. If you build the agent yourself, for example with [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview), your code sets the order of the steps and the points where a person [has to approve](https://docs.langchain.com/oss/python/langgraph/interrupts). The model decides only what you leave to it. You then run the agent from [your own image](agents.html#own-images) (BYO), as the example [`10-own-image`](https://github.com/prokube/examples/tree/main/kagent/10-own-image) does.

What such an agent lacks is something outside of it that keeps track of the steps, repeats them, and wakes it up at the right time. This is where workflows come in. Use one when the process needs one of these:

| The process must | Agent, also with your own code | Workflow |
|---|---|---|
| **Continue after a crash** | The answer in progress is lost. You start it again, and steps that were already done may run twice. | Every finished step is recorded. The run continues with the next one. |
| **Handle many requests at once** | All requests start right away. If the platform has no room for more, a request waits for about a minute and is then refused. The caller has to send it again. | Requests wait in a queue until a worker is free, even if none is running. You set how many steps run at the same time, for example to stay within the rate limit of a model. |
| **Repeat failed steps** | Your code or the model can try again, but only while the agent is working. | You set the time limit and the retries of each step. Temporal repeats only this step, for days if necessary. |
| **Wait for days or weeks** | An agent can wait for an approval or an answer in its conversation, but not for a date. The conversation ends after seven days without activity. | A run waits for a date, a person, or another system, and can act when a deadline passes. |

Many processes need both. Let the workflow control the order and call an agent for the steps that need judgment, such as reading an email. On prokube, the agent runs in kagent, where you can manage, share, and trace it like every other agent, and the workflow calls it as one step. Temporal's own AI examples build the agent into the workflow instead.

For steps that process data or train models and never wait for anything outside, use [Pipelines](../mlops/pipelines.html).

## Core Concepts

What you write:

- A **[workflow](https://docs.temporal.io/workflows)** defines the order of the steps and what to wait for. Temporal repeats this code to restore a run, so it must [decide the same way every time](https://docs.temporal.io/workflow-definition#deterministic-constraints): no calls to other systems and no random numbers.
- An **[activity](https://docs.temporal.io/activities)** is one step, such as a call to an agent. It can contain any code. If it fails, Temporal repeats it according to its [retry policy](https://docs.temporal.io/encyclopedia/retry-policies), so running it twice must do no harm.
- A **[worker](https://docs.temporal.io/workers)** is the program that runs both. It asks the server for work. If no worker runs, nothing is lost: the runs wait.

What happens when it runs:

- The **[server](https://docs.temporal.io/temporal-service)** stores every run and hands out the work, but never runs your code. It is part of prokube, and each workspace has its own [namespace](https://docs.temporal.io/namespaces) on it.
- A **[run](https://docs.temporal.io/workflow-execution)** is one execution of a workflow, for example for one order. You choose its [workflow ID](https://docs.temporal.io/workflow-execution/workflowid-runid), such as the order number, and two runs with the same ID can't be open at the same time. Its [event history](https://docs.temporal.io/workflow-execution/event) records every step with input and result. With it, a run continues after a crash.
- A **[task queue](https://docs.temporal.io/task-queue)** holds the work until a worker takes it. Runs and workers find each other by its name. If two workers use the same name, they share the work.
- A **[signal](https://docs.temporal.io/sending-messages)** is a message to a run, such as an approval or a delivery. The run can wait for it.
- A **[timer](https://docs.temporal.io/workflow-execution/timers-delays)** lets a run wait for a time or a deadline. No program has to run meanwhile.
- A **[schedule](https://docs.temporal.io/schedule)** starts runs at fixed times.

### Where the Worker Runs

| Where | Use it for | You need |
|---|---|---|
| Your computer | Developing with your own editor and debugger, if the workflow needs no agents or tools of the workspace | A login, see [Use Your Own Computer](#use-your-own-computer) |
| A [Lab](../labs/index.html) | Developing with the agents and tools of your workspace | A Lab with **Run workflows on Temporal** under **Configurations**, which is selected by default |
| A Deployment | Production, and everything others depend on | An image with your code, see [Deploy a Worker](#deploy-a-worker) |

## Quick Start

This quick start moves money between two accounts: withdraw it, deposit it, and pay it back if the deposit fails. The code is Temporal's own [example](https://github.com/temporalio/money-transfer-project-template-python), and their [tutorial](https://learn.temporal.io/getting_started/python/first_program_in_python/) explains it line by line. The bank is only simulated, in the memory of the worker.

It runs in a [Lab](../labs/index.html), where the example is already there. If you have no Lab, use [your own computer](#use-your-own-computer), or follow the tutorial there, which needs no prokube.

Open a [JupyterLab](../labs/jupyterlab.html) Lab that has **Run workflows on Temporal** under **Configurations**. Open a terminal in it and start the worker. It prints nothing while it waits for work:

```bash
cd ~/examples/workflows/01-money-transfer
pip install temporalio==1.38.0
python run_worker.py
```

If the folder is missing, update your copy of the [examples](https://github.com/prokube/examples) with `git -C ~/examples pull`.

Start a transfer in a second terminal of the same Lab. This script stands in for your own app, such as an online shop:

```bash
cd ~/examples/workflows/01-money-transfer
python run_workflow.py
```

You can follow the transfer under **Workflows** → **Runs**. To see why a workflow is worth it, [repair a transfer while it runs](https://github.com/prokube/examples/tree/main/workflows/01-money-transfer#repair-a-transfer-while-it-runs).

### What the Code Looks Like

Two files make up the process. The code below is a shorter version of those in the example. `activities.py` contains the steps:

```python
from temporalio import activity


@activity.defn
async def withdraw(amount: int) -> str:
    return f"withdrew {amount}"


@activity.defn
async def deposit(amount: int) -> str:
    return f"deposited {amount}"


@activity.defn
async def refund(amount: int) -> str:
    return f"paid back {amount}"
```

`workflows.py` contains the process:

```python
from datetime import timedelta

from temporalio import workflow
from temporalio.common import RetryPolicy
from temporalio.exceptions import ActivityError

with workflow.unsafe.imports_passed_through():
    from activities import deposit, refund, withdraw


@workflow.defn
class MoneyTransfer:
    @workflow.run
    async def run(self, amount: int) -> str:
        limit = timedelta(seconds=5)
        await workflow.execute_activity(withdraw, amount, start_to_close_timeout=limit)
        try:
            return await workflow.execute_activity(
                deposit,
                amount,
                start_to_close_timeout=limit,
                retry_policy=RetryPolicy(maximum_attempts=10),
            )
        except ActivityError:
            return await workflow.execute_activity(
                refund, amount, start_to_close_timeout=limit
            )
```

The other files in the folder sign in ([`client_provider.py`](https://github.com/prokube/examples/blob/main/workflows/01-money-transfer/client_provider.py)), run the worker (`run_worker.py`), and start a run (`run_workflow.py`).

### Use Your Own Computer

You can run the worker on your computer while the runs stay in your workspace. This way you try a change, or stop at a breakpoint, without building or deploying anything.

Clone the [examples](https://github.com/prokube/examples), install [uv](https://docs.astral.sh/uv/) and the [`pk` command line](sandboxes.html), and sign in:

```bash
uv tool install 'prokube-sdk[cli] @ git+https://github.com/prokube/prokube-sdk.git@v1.1.0'
pk auth login https://<your-prokube-domain> --workspace <workspace>
export TEMPORAL_ADDRESS=<your-prokube-domain>:443
export TEMPORAL_NAMESPACE=<workspace>
```

In this terminal, start the worker, and a run in a second one:

```bash
cd examples/workflows/01-money-transfer
uv run --with temporalio==1.38.0 run_worker.py
```

You have the same rights as in the prokube UI, so you must be an editor to run a worker. `client_provider.py` gets a token from `pk` and renews it, because it is valid only for a few minutes.

- If a worker for the same task queue runs in the cluster, too, both share the work, and some steps of real runs end up on your computer. Use another task queue while you develop.
- Set `TEMPORAL_DEBUG=1` to stop at breakpoints. Otherwise Temporal treats a workflow that stands still for two seconds as broken.
- Agents and MCP servers of the workspace can't be reached this way. Use a Lab for workflows that call them.

You can also develop without prokube, with [Temporal's own server](https://docs.temporal.io/develop/python/set-up-your-local-python) on your computer or with [tests](https://docs.temporal.io/develop/python/best-practices/testing-suite) that need no server.

## More Examples

| Example | Use when |
|---|---|
| [`01-money-transfer`](https://github.com/prokube/examples/tree/main/workflows/01-money-transfer) | You want to learn the basics, first with your Lab as the worker and then with a Deployment. |
| [`02-collect-quotes`](https://github.com/prokube/examples/tree/main/workflows/02-collect-quotes) | You want a process that runs for weeks: it asks suppliers for quotes, reminds them, lets two agents read and compare the quotes, and waits for the decision of a person. |
| [`03-quotes-from-outside`](https://github.com/prokube/examples/tree/main/workflows/03-quotes-from-outside) | You want other systems outside the cluster to start runs or send them messages. |

[`workflows.ipynb`](https://github.com/prokube/examples/blob/main/workflows/workflows.ipynb) runs the first two from a notebook.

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

Pods with the label can sign in to Temporal as their ServiceAccount, without an API key. prokube sets `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, and `TEMPORAL_TOKEN_FILE` for them. The token in the file expires after an hour and Kubernetes renews it, so long-running programs have to read it again. `connect.py` in the examples does this. The same label works for a program that only starts runs. If it is a Deployment, it also appears under **Workers**, as **Not connected**, which you can ignore.

Deleting a worker does not end its runs. They wait until another worker listens on their task queue.

Before others depend on a workflow:

- **Limit the retries.** Without `schedule_to_close_timeout`, Temporal repeats a step that can't work, for example because of a wrong address, forever.
- **Limit the load.** A worker runs up to 100 steps at the same time. If a model or another system can't take that many, set `max_concurrent_activities`. The other steps wait.
- **Tell somebody about failures.** Nobody gets a message when a run fails. Catch `ActivityError` in the workflow and call a step that sends one.
- **Write only once.** Send a key with every write, so that the other system ignores a repeated one, as `place_order` in [`02-collect-quotes`](https://github.com/prokube/examples/tree/main/workflows/02-collect-quotes) does.

## Start and Follow Runs

**Runs** lists the runs of the workspace. Choose **Start run** to start one by hand, for example for a test. Applications start runs with a Temporal SDK, as `start.py` in `02-collect-quotes` does.

![Runs of a workspace with their status, task queue, and duration, and a notice about a task queue without a worker](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/workflows/runs.png)

Open a run to see its **Timeline**. Select a step for its input, result, and errors.

![Timeline of a run in which an agent reads a support request, three tools run at the same time, and the agent drafts the answer](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/workflows/run-timeline.png)

If a run does not continue:

- **Stuck**: the workflow code itself fails. Fix it and update the worker. The run then continues where it stopped.
- **No worker is ready for the task queue**: check under **Workers** that a worker is ready and listens on this task queue.

To end a run, use **Request cancellation**, which lets the workflow finish or undo its current step. **Terminate** stops the run at once, without any cleanup. See [Cancellation and Termination](https://docs.temporal.io/evaluate/features/cancellation-and-termination). A run that is stuck or has no worker does not react to a cancellation request until that is fixed.

Everything else, such as [schedules](https://docs.temporal.io/develop/python/workflows/schedules) and the full event history, is in Temporal's own UI. **Open in Temporal** leads there. If the sign-in ends with `State cookie is not set in request`, its page was open for more than an hour: follow the link again.

## Let a Person Approve

A run can wait for the decision of a person. The agent proposes something and is done, the workflow waits and then acts. In the example [`02-collect-quotes`](https://github.com/prokube/examples/tree/main/workflows/02-collect-quotes), an agent recommends a supplier, and a person chooses one. The choice is a signal:

```python
@workflow.signal
def choose(self, supplier: str) -> None:
    if self.proposed is not None and self.choice is None:
        self.choice = supplier
```

```python
await workflow.wait_condition(
    lambda: self.choice is not None, timeout=timedelta(days=14)
)
```

kagent can also ask for an approval: with `requireApproval` on a tool, the agent stops before it calls this tool. Choose by who decides, and when:

| | Approval in the agent | Approval in the workflow |
|---|---|---|
| **Fits** | You work with the agent yourself and want to see critical calls first | A process that runs without you, or that others depend on |
| **Who decides** | The person who talks to the agent | Every editor of the workspace, or an app of your own |
| **How long it waits** | Until the conversation ends, by default after seven days without activity | As long as you set. The workflow can also remind somebody or act after a deadline |
| **What it protects** | The agent asks before it calls the tool. It is meant against mistakes, not as a security boundary | The step runs only after the decision, because the workflow runs it and not the agent |

The chat on the **Agents** page can't answer such a question yet. You need a client that supports it.

A decision reaches the run in one of these ways:

- **Temporal's UI**: open the run, follow **Open in Temporal**, and choose **More Actions > Send a Signal**. The run records your email.
- **A script**, such as `choose.py` in the example. On your computer, the run records your email, in a pod the name of its ServiceAccount.
- **An app of your own**, such as a chat bot, that runs in the workspace. The run then records the app, so let the app check who decides and send the name along.

Keep in mind:

- Every editor of the workspace can approve, also their own runs. To let only some people decide, check it in your app.
- Show the person facts that the workflow has looked up itself, not only what the agent says.
- If something must never happen without a person, don't use an MCP server for it, since other agents of the workspace may use it, too. Call the system directly in an activity, with a password from a [Secret](../platform/kubernetes.html#kubernetes-secrets) that only the worker gets.

## Receive Events from Outside the Cluster

Many processes start with an event in another system, such as an order in a web shop, or wait for one. Temporal itself accepts only people who are signed in and pods of the workspace, no API keys. Put a small web service in between: it receives the event, checks it, and starts a run or sends a [signal](https://docs.temporal.io/develop/python/workflows/message-passing) to one that waits. The example [`03-quotes-from-outside`](https://github.com/prokube/examples/tree/main/workflows/03-quotes-from-outside) is a good start.

The service only starts the run and answers right away. The work itself waits in the task queue, so many events at once don't overload your agents.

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

Open runs continue with the new code as soon as you update the worker, so the code must fit what these runs have already done. If you add, remove, or reorder steps, follow Temporal's guide to [versioning](https://docs.temporal.io/develop/python/workflows/versioning). Their [replay sample](https://github.com/temporalio/samples-python/tree/main/replay) shows how to check open runs before you deploy.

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
