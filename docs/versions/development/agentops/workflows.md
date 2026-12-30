# Workflows

prokube runs workflows on [Temporal](https://temporal.io/). A workflow is a process written in code that can take minutes or months. It repeats steps that fail, waits for people and other systems, and continues after a crash.

::: info Temporal documentation
This page covers what is specific to prokube. Temporal explains how to write workflows:

- [Temporal documentation](https://docs.temporal.io/)
- [Quickstarts](https://docs.temporal.io/quickstarts) for Python and other languages
- [Temporal Python SDK](https://docs.temporal.io/develop/python)
- [Temporal Web UI](https://docs.temporal.io/web-ui)
:::

## When to Use Workflows

Steps in a fixed order don't need a workflow. An agent that you [build yourself](agents.html#own-images), for example with [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview), can also run them, and [ask a person for approval](https://docs.langchain.com/oss/python/langgraph/interrupts). See the example [`10-own-image`](https://github.com/prokube/examples/tree/main/kagent/10-own-image).

Use a workflow if the process must do one of these:

| The process must | Agent | Workflow |
|---|---|---|
| **Continue after a crash** | Starts over, and steps may run twice | Goes on with the next step |
| **Handle many requests at once** | Refuses requests after about a minute if the platform is full | Keeps them in a queue |
| **Repeat failed steps** | Only while it is running | For days if necessary |
| **Wait for days or weeks** | Can't wake up at a date. Its conversation ends after seven days without activity | Waits for a date, a person, or another system |

Many processes need both: the workflow controls the order and calls an agent in kagent for the steps that need judgment. This run handles an invoice: an agent reads it and compares it with the order, a person decides two days later, and the booking is repeated until it works.

![Timeline of a run: an agent reads an invoice, two tools run at the same time, the agent compares invoice and order, the run waits two days for a decision, and the booking needs three attempts](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/workflows/invoice-timeline-framed.png)

To process data or train models, use [Pipelines](../mlops/pipelines.html).

## Core Concepts

- **[Workflow](https://docs.temporal.io/workflows)**: the order of the steps, and what to wait for.
- **[Activity](https://docs.temporal.io/activities)**: one step, such as a call to an agent. If it fails, Temporal repeats it, so running it twice must do no harm.
- **[Worker](https://docs.temporal.io/workers)**: your program that runs workflows and activities. It asks Temporal for work. If no worker runs, the work waits.
- **[Run](https://docs.temporal.io/workflow-execution)**: one execution of a workflow, for example for one order.
- **[Task queue](https://docs.temporal.io/task-queue)**: the name by which runs and workers find each other. Workers with the same task queue share the work.
- **[Signal](https://docs.temporal.io/sending-messages)**: a message to a run, such as an approval.

prokube runs the Temporal server for you. The server records every finished step, but never runs your code.

### Where the Worker Runs

| Where | Use it for |
|---|---|
| [Your computer](#use-your-own-computer) | Developing with your own editor and debugger. To call agents and MCP servers of the workspace, use their external URL and an [API key](../platform/api_keys.html) |
| A [Lab](../labs/index.html) | Developing with agents and MCP servers of the workspace, without an API key |
| A [Deployment](#deploy-a-worker) | Everything that others depend on |

## Quick Start

This example moves money between two accounts, and pays it back if the deposit fails. The bank is only simulated. The code is [Temporal's own](https://github.com/temporalio/money-transfer-project-template-python), and their [tutorial](https://learn.temporal.io/getting_started/python/first_program_in_python/) explains it line by line.

Open a terminal in a [JupyterLab](../labs/jupyterlab.html) Lab and start the worker. It prints nothing while it waits for work:

```bash
cd ~/examples/workflows/01-money-transfer
pip install temporalio==1.38.0
python run_worker.py
```

Start a transfer in a second terminal. Normally, your own app does this, such as an online shop:

```bash
cd ~/examples/workflows/01-money-transfer
python run_workflow.py
```

You find the transfer under **Workflows** → **Runs**.

The example also shows [what happens if a step has a bug](https://github.com/prokube/examples/tree/main/workflows/01-money-transfer#repair-a-transfer-while-it-runs): you break the deposit, and the transfer waits. Once you fix the code, the same transfer finishes, and the money is withdrawn only once.

If the folder is missing, run `git -C ~/examples pull`. New Labs can use Temporal by default. If the worker stops with `KeyError: 'TEMPORAL_ADDRESS'`, edit the Lab and select **Run workflows on Temporal** under **Configurations**.

### What the Code Looks Like

These are shortened excerpts. Each step is a function in `activities.py`:

```python
@activity.defn
async def withdraw(amount: int) -> str:
    return f"withdrew {amount}"
```

`workflows.py` puts the steps in order:

```python
@workflow.defn
class MoneyTransfer:
    @workflow.run
    async def run(self, amount: int) -> str:
        await workflow.execute_activity(withdraw, amount, start_to_close_timeout=LIMIT)
        try:
            return await workflow.execute_activity(
                deposit,
                amount,
                start_to_close_timeout=LIMIT,
                retry_policy=RetryPolicy(
                    non_retryable_error_types=["InvalidAccountError"]
                ),
            )
        except ActivityError:
            return await workflow.execute_activity(
                refund, amount, start_to_close_timeout=LIMIT
            )
```

Put calls to other systems, random numbers, and the current time into activities, not into the workflow itself. After a crash, a worker runs the workflow code from the top again and takes the results of finished steps from Temporal's records. This only works if the code [takes the same path again](https://docs.temporal.io/workflow-definition#deterministic-constraints).

### Use Your Own Computer

Run the worker on your computer to try a change without building or deploying it. The runs stay in your workspace, and you must be an editor there.

Clone the [examples](https://github.com/prokube/examples), install [uv](https://docs.astral.sh/uv/) and the [`pk` command line](sandboxes.html), and sign in:

```bash
uv tool install 'prokube-sdk[cli] @ git+https://github.com/prokube/prokube-sdk.git@v1.1.0'
pk auth login https://<your-prokube-domain> --workspace <workspace>
```

Then start the worker:

```bash
export TEMPORAL_ADDRESS=<your-prokube-domain>:443
export TEMPORAL_NAMESPACE=<workspace>
cd examples/workflows/01-money-transfer
uv run --with temporalio==1.38.0 run_worker.py
```

Start a run in a second terminal in the same way, with `run_workflow.py`.

- If this worker also runs somewhere else, such as in your Lab, stop it there. Otherwise, Temporal divides the steps between both, and some run with the code in the Lab. To keep both running, change the name of the task queue in `shared.py` on your computer.
- Set `TEMPORAL_DEBUG=1` to stop at breakpoints. Otherwise Temporal treats a workflow that pauses for two seconds as broken.

## More Examples

- [`02-collect-quotes`](https://github.com/prokube/examples/tree/main/workflows/02-collect-quotes): a process over weeks. It asks suppliers for quotes, reminds them, lets two agents compare the quotes, and waits for the decision of a person.
- [`03-quotes-from-outside`](https://github.com/prokube/examples/tree/main/workflows/03-quotes-from-outside): systems outside the cluster start this process and send it messages.

## Deploy a Worker

A worker in a Lab stops when the Lab stops. For production, we and [Temporal](https://docs.temporal.io/best-practices/worker#package-and-configure-workers-for-flexibility) recommend that you package your code as a container image and run it as a Deployment.

### Build an Image

The image contains everything that the worker needs: your workflows, your activities, the script that starts the worker, and the Python packages. This is the [`Dockerfile`](https://github.com/prokube/examples/blob/main/workflows/01-money-transfer/Dockerfile) of the Quick Start example:

```dockerfile
FROM python:3.13-slim
WORKDIR /workflow
RUN pip install --no-cache-dir temporalio==1.38.0
COPY *.py ./
USER 1000
CMD ["python", "run_worker.py"]
```

Build the image and push it to your container registry, for example [in your Lab](../labs/index.html#building-container-images):

```bash
docker login <registry>
docker buildx build -t <registry>/money-transfer:1.0.0 --push .
```

### Create the Worker

Open **Workflows** under **Agents** and choose **Workers** → **Create worker**. Enter a name and your image. Take passwords and API keys from a [Kubernetes Secret](../platform/kubernetes.html#kubernetes-secrets).

![Create worker dialog with name, image, registry credentials, command, and an environment variable from a Secret](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/workflows/create-worker-framed.png)

With `kubectl` or GitOps, create a Deployment with your image and add this label to its Pods:

```yaml
spec:
  template:
    metadata:
      labels:
        access-temporal: "true"
```

With it, they sign in to Temporal as their ServiceAccount, without a password. prokube sets `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, and `TEMPORAL_TOKEN_FILE`. The token in this file expires after an hour, so read it again regularly, as [`connect.py`](https://github.com/prokube/examples/blob/main/workflows/02-collect-quotes/connect.py) does.

## Start and Follow Runs

Usually, your own app starts the runs, such as a shop that starts one for every order. What it needs depends on where it runs:

- **In the workspace**: the app uses a Temporal SDK, and its Pods need the label `access-temporal: "true"`, like those of a [worker](#create-the-worker). In the prokube UI, the app then also appears on the **Workers** tab, because this tab shows every Deployment with the label. If the app only starts runs, its status is **Not connected**, which is normal.
- **Outside the cluster**: the app calls a small web service in the workspace, which starts the run. It needs an API key, but no label. See [Receive Events from Outside the Cluster](#receive-events-from-outside-the-cluster).

To start a run by hand, choose **Start run** on the **Runs** tab.

![Runs of a workspace with their status, task queue, and duration](https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/agentops/workflows/runs-framed.png)

Open a run to see its steps on the **Timeline**. Select a step for its input, result, and errors.

If a run does not continue:

- The status **Stuck** means that the workflow code has a bug. Fix it and update the worker, and the run continues.
- If **no worker is ready for the task queue**, check under **Workers** that one is ready and uses this task queue.

To end a run, choose **Request cancellation**, which lets the workflow clean up first. **Terminate** stops it at once, also if it is stuck or has no worker.

**Open in Temporal** leads to Temporal's own UI, for example for [schedules](https://docs.temporal.io/develop/python/workflows/schedules). If the sign-in ends with `State cookie is not set in request`, choose it again: the sign-in page was open for more than an hour.

## Let a Person Approve

A run can wait for a person for days or weeks. In [`02-collect-quotes`](https://github.com/prokube/examples/tree/main/workflows/02-collect-quotes), an agent recommends a supplier, and a person chooses one. The choice is a signal:

```python
@workflow.signal
def choose(self, supplier: str) -> None:
    if self.proposed is not None and self.choice is None:
        self.choice = supplier
```

Only the first choice counts, and only once there is a proposal. The workflow waits for it for up to 14 days:

```python
await workflow.wait_condition(
    lambda: self.choice is not None, timeout=timedelta(days=14)
)
```

### Who Can Approve

| Who | How | What the run records |
| --- | --- | --- |
| **Editors of the workspace** | In Temporal's UI: open the run, follow **Open in Temporal**, and choose **More Actions > Send a Signal**. Or with a script, such as `choose.py` in the example | The person's email, or the ServiceAccount if the script runs in a Lab or another Pod |
| **A group**, such as `board-members` in Keycloak | In an app that you build or already use, such as a chat bot in Teams | The app, so let it send the person's name along |

The people in the group don't need access to the workspace. prokube doesn't check the group, so your app does it:

1. **Check who it is.** The app signs the person in with Keycloak or your company's login, and checks that they are in the group. An administrator sets up the sign-in, see [Application Authentication](../admin/application_authentication.html).
2. **Show what it is about.** Show the original data, not only what the agent says about it.
3. **Send the decision** and the person's name to the run. An app in the workspace sends the signal itself. An app outside the cluster calls a [small web service](#receive-events-from-outside-the-cluster) in the workspace, which sends it.

### Make Sure Nobody Bypasses It

- **Editors can always approve**, also their own runs and without your app. Run critical processes in a workspace that only GitOps deploys to, where people are only viewers.
- **Agents must not have another way.** If something must never happen without approval, call the system in an activity and not through an MCP server, which other agents could use without asking.

### Approvals in kagent

kagent can also ask before an agent calls a tool, with `requireApproval`. This fits when you work with the agent yourself: only the person in the conversation can answer, and only while it is open. The chat on the **Agents** page does not support it yet.

## Receive Events from Outside the Cluster

Systems outside the cluster can't sign in to Temporal. Put a small web service in between that receives the event and starts a run or sends a signal, as in [`03-quotes-from-outside`](https://github.com/prokube/examples/tree/main/workflows/03-quotes-from-outside).

Deploy it as a [Knative Service](../mlops/knative.html) with the Pod label `access-temporal: "true"`. prokube gives it this URL:

```text
https://<your-prokube-domain>/svc/serving/<workspace>/<service-name>
```

Callers need an [API key](../platform/api_keys.html). Create one for each sender, and select only this service.

- **Expect the same event twice.** Senders repeat an event if they get no answer. Put something from the event into the workflow ID, such as the order number, and set `REJECT_DUPLICATE`. Temporal then [refuses a second run](https://docs.temporal.io/workflow-execution/workflowid-runid#workflow-id-reuse-policy) until the first one is deleted. Signals can arrive twice, so let the workflow ignore repeated ones.
- **Tell senders whether to try again.** Answer with `5xx` if they should, otherwise with `4xx`.
- **Keep the service running.** Knative stops services without requests. Set [`min-scale`](../mlops/knative.html#scaling) to `1` if events must not wait for a new Pod.
- **Senders without API keys**, such as GitHub webhooks, need a tool in between that adds the key.
- **A mailbox or a queue** needs no URL. Let a Pod with the same label read it and start the runs.

## Change a Workflow

[Build an image](#build-an-image) with the changed code and a new tag, such as the Git commit. If you reuse a tag, Kubernetes may keep running the old code, and you can't go back to it later. Then choose **Edit** for your worker on the **Workers** tab and enter the new image.

Open runs continue with the new code. If you add, remove, or reorder steps, it may no longer fit what these runs have already done. Temporal has two solutions:

- **[Worker Versioning](https://docs.temporal.io/production-deployment/worker-deployments/worker-versioning)**, which Temporal recommends for production. The old and the new code run side by side as two workers, and open runs can finish with the code they started with. You deploy the second worker, switch new runs to it, and remove the old one yourself.
- **[Patching](https://docs.temporal.io/develop/python/workflows/versioning#patching)**. The new code keeps the old steps for open runs, so one worker is enough.

Temporal's [replay sample](https://github.com/temporalio/samples-python/tree/main/replay) shows how to check open runs before you deploy.

## Before You Go to Production

Go through Temporal's [checklist for workers](https://docs.temporal.io/best-practices/worker#quick-checklist) first. Then check these points:

- **Run at least two Pods** per worker, so that the work continues if one of them fails. Set the number under **Pods and resources**.
- **Give every image a new tag**, and plan what happens to open runs when you [change a workflow](#change-a-workflow).
- **Limit how long a step is repeated** with `schedule_to_close_timeout`. Without it, a step that can't work is repeated forever.
- **Limit the load** with `max_concurrent_activities`, if a model or another system can't take 100 steps at the same time.
- **Tell somebody about failures.** Nobody gets a message when a run fails. Catch `ActivityError` in the workflow and call a step that sends one.
- **Write only once.** Send a key with every write, so that the other system ignores a repeated one, as `place_order` in [`02-collect-quotes`](https://github.com/prokube/examples/tree/main/workflows/02-collect-quotes) does.

## Access and Retention

- Editors of the workspace can start and end runs and manage workers. Viewers can only look.
- Every member can read the inputs and results of runs, so keep passwords and API keys out of them.
- A workflow has the permissions of its worker's ServiceAccount, not of the person who started the run. This is `default`, unless you enter another one under **Pods and resources**.
- Finished runs are deleted after 30 days by default. Store results that you need for longer somewhere else.

## Related Pages

- [Agents](agents.html)
- [MCP Servers](mcp_servers.html)
- [Pipelines](../mlops/pipelines.html)
- [Labs](../labs/index.html)
- [Kubernetes Resources](../platform/kubernetes.html)
- [Workflow Administration](../admin/workflows.html)
