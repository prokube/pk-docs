# Agent Instructions

## Project

This repository contains the new public documentation site for prokube by prokube.ai.

- Build new documentation here on a green field.
- Existing documentation can be used as source material and factual reference.
- Do not copy legacy pages verbatim into this repository.
- Prefer native pages that fit this site's structure, tone, and information architecture.
- The generated site is static and intended to be deployable under `/docs/`.

## Branding And Tone

- Write the product name as `prokube` in user-facing content.
- Use `prokube.ai` for the company name, legal entity, public domain, URLs, email/domain references, and company actions.
- Do not write `ProKube`, `Prokube`, or use `prokube.ai` as the product name.
- Keep actual URLs unchanged, for example `https://prokube.ai/` and `https://docs.prokube.ai/`.
- Use a sober, developer-friendly tone.
- Be concise, specific, and information-dense; avoid marketing filler, AI buzzword-heavy phrasing, and non-value-adding side remarks.
- Edit hard: remove throat-clearing and sentences that do not help the reader act or decide.
- Write for human readers first. Repetition is acceptable when it keeps a section understandable on its own, such as a one-line reminder of a key constraint or a short recap before a task. Remove repetition that restates the same facts at length, or the same list in several places on a page; keep one full explanation and link to it.
- Explain operational and security implications plainly.

## Content Guidelines

- Treat docs as product documentation, not as implementation notes.
- Prefer short pages with clear headings, task-oriented sections, and concrete examples.
- Keep facts aligned with the current platform behavior.
- If facts are uncertain, verify in source repos or ask before documenting.
- Do not document planned behavior as existing behavior.
- Describe current behavior without unanchored history such as "earlier releases", "older platform versions", "before the upgrade", or "now" and "no longer" when they describe a change between releases. Ordinary uses such as "tokens you no longer need" are fine. When behavior depends on the release a resource was created in or upgraded from, name the release, for example "From prokube 1.10, ..." or "Servers deployed before prokube 1.10 ...". Do not add release-specific upgrade sections or steps: `admin/upgrading.md` holds general upgrade guidance, and release-specific procedures belong in the release's update notes.
- Avoid exposing credentials, tokens, internal-only URLs, or customer-specific details.
- For pages that are intentionally incomplete, add a visible VitePress `::: info Documentation in progress` block near the top. Do not leave bare TODO lists as public-facing documentation.
- Put cross-cutting platform concepts such as Workspaces, Kubernetes resources, API access, observability, and shared security implications under `Foundation`; link to them from Labs, MLOps, and AgentOps pages instead of duplicating long explanations.

## Documenting the UI

- A page must make sense without its screenshots, which are not searchable, not read by screen readers, and go stale. Name the labels readers need to find, and explain what the UI does not say, such as consequences, permissions, and gotchas. Do not transcribe field hints or list a panel's tiles and columns.
- Do not document validation that the form enforces, such as character limits, allowed characters, decimal places, or numeric ranges. Keep limits that affect planning, such as file sizes, item counts, and retention periods.
- For short-lived operation states such as **Applying** or **Failed**, say what to do in each, not only what it means; reserve tables for states readers act on differently. Prefer instructions over disclaimers, but keep a negation that prevents a likely misreading, such as "unavailable does not mean zero calls".
- Use the same wording for a caveat that appears on several pages.
- Treat pkui `docs-impact` comments as source material, not draft text. Verify them against current pkui `main`, because later PRs rename or move things. If not essential for readability or understanding, leave out API routes, request mechanics, internal module or capability names, and edge cases readers can't act on.
- Use the names from the sidebar and page titles. When the UI renames something, search all pages, alt texts, and screenshots for the old name.
- Describe effects, not mechanics, and check that a general claim holds for every control it covers.
- When an existing control doesn't apply to a feature, such as egress profiles and sandboxes, say so on the control's page too.

`scripts/prose_signals.mjs` flags UI-enforced limits and unanchored history in changed pages. Its findings are advisory.

## Tool Documentation Pattern

For pages about upstream tools used in prokube, especially MLOps tools such as Kubeflow Pipelines, Katib, MLflow, KServe, and related components, use a consistent pattern:

- Start by linking to the upstream documentation for the tool itself. Do not rewrite full upstream concepts or reference material.
- Then explain how the tool is exposed, configured, secured, and operated in prokube.
- Focus on prokube-specific behavior: workspace scope, authentication, storage, examples, UI entry points, operational limits, and integration with other platform components.
- Use the `prokube/examples` repository where possible for concrete examples and task flows.
- Avoid framing each page as "prokube is based on X". Treat the upstream project as the tool reference and the page as the guide to using it productively on prokube.

## Source Repositories

Use sibling repositories as references when checking facts. Do not assume they are already cloned or located at a fixed absolute path.

Before relying on another repo:

- Check whether it exists next to this repository.
- If it is missing and the task requires it, clone it from the prokube GitHub organization or ask if the correct remote is unclear.
- Do not reference temporary worktrees, local-only branches, or non-persistent paths in documentation.

Useful repositories:

- `pkui`: current UI and backend behavior. Use this for user-facing feature names, API routes, UI flows, screenshots, and operational behavior exposed through pkui.
- `pkui/frontend`: React frontend modules and visible UI labels. Check this when documenting navigation, forms, pages, or screenshots.
- `pkui/backend-main`: main FastAPI backend. Check this for API semantics, auth headers, namespace/workspace behavior, and feature capabilities.
- `prokube`: platform repository for cluster components, ingress/auth/gateway configuration, and deployment facts.
- `prokube-neo`: companion repository to `prokube` for the newer platform stack and docs prototype material. Use its docs as source material, not as page structure to preserve.
- `prokube-images`: container image definitions, including sandbox images. Check this when documenting available sandbox images or image capabilities.
- `prokube-website`: public website implementation, branding assets, visual language, and Cloud Build/deployment hints.
- `prokube-sdk` and `prokube-sdk-ts`: SDK behavior, examples, auth headers, and client-side API paths.
- `sandbox-mcp`: MCP server behavior for prokube.ai Sandboxes.
- Legacy docs at `docs.prokube.ai`: reference for historical coverage and terminology. Validate before reusing any facts.

When repos disagree, prefer current shipped behavior in `pkui` and persistent platform configuration in `prokube`/`prokube-neo`. Note uncertainty rather than guessing.

## Technical Guidelines

- This is a VitePress site using content under `docs/`.
- VitePress config lives in `docs/.vitepress/config.mts`.
- Theme styling lives in `docs/.vitepress/theme/style.css`.
- Root-level public assets that must be served at stable paths, such as logos and favicons, should live under `docs/public/`.
- Store documentation screenshots and image diagrams in the public Cloud Storage bucket `gs://prokube-docs-pictures/pk-docs/`, not in this repository. Screenshots use `screenshots/<area>/...` (`admin`, `labs`, `mlops`, `platform`, or `agentops`); diagrams use `diagrams/<area>/...`.
- Put cross-cutting screenshots under `screenshots/platform/`, including pod quota, kubeconfig, registry credentials, Kubernetes Secrets, and workspace selection. Keep logos and the favicon local under `docs/public/`; keep source-rendered Vue diagrams in the theme.
- The default base path is `/docs/`; preserve this unless explicitly asked to change it.
- `cleanUrls` is disabled intentionally for static GCS-friendly `.html` links.

### Documentation Images

- Capture PNGs with Playwright in a browser context created with `deviceScaleFactor: 2`; save with `scale: 'device'`. Check the pixel dimensions: a 1440 CSS-pixel viewport should produce a 2880-pixel-wide capture before framing.
- Use the smallest desktop viewport that shows the task without clipping controls. For larger text, narrow the viewport or use modest browser zoom before capture; avoid long full-page images and do not upscale the saved PNG.
- Match the existing `*-framed.png` screenshots: rounded macOS-style window corners, a clean title bar without the address, and a soft shadow on transparent padding. Preserve the capture's resolution and keep the frame separate from the UI content.
- Wait for loading to finish, move the pointer off the content, and dismiss transient notifications. Check the finished image at its displayed width in the docs; capture a focused panel or split the view if the text is too small.
- Use absolute public URLs in Markdown and HTML: `https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/<area>/<filename>` or the corresponding `diagrams/` path. Include descriptive alt text.
- The bucket is public. Inspect images for credentials, tokens, internal-only URLs, customer data, and other sensitive content before uploading.
- Use lowercase descriptive filenames and a new filename when replacing an image. Different documentation versions can reference the same object; do not overwrite or delete an existing object without checking all references and obtaining approval.
- Upload from a temporary location with `--no-clobber`, then verify the public URL returns the correct image before adding a reference or removing a local copy. Do not change bucket permissions or create another bucket without approval.

```bash
gcloud storage cp --no-clobber /path/to/workspace-selection.png \
  gs://prokube-docs-pictures/pk-docs/screenshots/platform/workspace-selection.png
curl --fail --head \
  https://storage.googleapis.com/prokube-docs-pictures/pk-docs/screenshots/platform/workspace-selection.png
```

## Git Workflow

- Always fetch the latest PR base before starting work or resuming work on an existing branch. The base is `staging` unless the user explicitly specifies another branch: run `git fetch origin staging` before inspecting base content, creating a branch or worktree, or editing files. Never rely on a cached `origin/staging` or branch from an unrelated feature branch by default.
- Create new feature branches and worktrees from the freshly fetched `origin/staging`. For an existing branch, compare it with the fetched base before editing; if the base has advanced, resolve how to integrate those changes with the user before continuing. Preserve uncommitted work and do not silently rebase or merge.
- Work on feature branches for non-trivial changes.
- Do not commit directly to protected branches such as `staging`; create a feature branch and PR into `staging`.
- For assigned GitHub issues, create an isolated worktree from the freshly fetched `origin/staging` before editing:

```bash
git fetch origin staging
git worktree add worktrees/issue-<number> -b feature/issue-<number> origin/staging
```

- Do all issue work inside the issue worktree.
- Do not work on multiple issues in the same worktree.
- Stage only files that are part of the change; never use `git add .` or `git add -A`.
- Commit with a concise, descriptive message after verifying the change.
- Push the branch after committing when working in a repo with a configured remote.
- If creating a PR, include a short summary and the verification command that was run.
- Only deploy manually when explicitly asked. A normal docs edit should end at build verification and, when requested, a PR.

## Upstream Versions

- Prefer reading deployed versions from the cluster or linking to upstream documentation without a version. Keep explicit pins for release defaults, reproducible examples, and commands that cannot derive a compatible version.
- Use an unavoidable pin once per page and verify it against the relevant source:

  | Component | Verification source |
  |---|---|
  | Agent Substrate, `kubectl ate` | `prokube-neo` `paas/substrate/update/last_version_generated` and generated deployment images |
  | Release defaults | `prokube-release` `paas/prokube/base/paas_version_cm.yaml` at the target release tag or candidate, cross-checked against deployment manifests and image build pins |
  | KFP SDK and MLflow client | `prokube-images` `pk-notebook-images/requirements.txt` at the notebook image tag selected by `prokube`'s `paas/kubeflow/project-overlays/jupyter-web-app/configs/spawner_ui_config.yaml` |
  | prokube SDK | Release tags in `prokube-sdk` |

- Chart, application, and image versions are not interchangeable. For custom images such as MLflow, inspect the build definition at the deployed image's source tag; report and correct stale release metadata rather than copying it into docs.
- `prokube`'s `.hack/update_component_versions.sh` derives MLflow metadata from the released notebook client pin, not the server image. Check both: updating `prokube-images/main` is insufficient until new images are released and selected by the platform.
- Add components to Component Versions only when `paas-version` records them. Keep unrecorded versions out of the table, including tools bundled in sandbox images.
- Use supported runtime releases in installation examples, such as Node.js LTS. Check upstream lifecycle information rather than assuming an old example remains supported.
- Update unreleased facts under `docs/versions/development/`; preserve release-specific defaults in published snapshots.

## Releases

When cutting a docs version for a new prokube release, follow the release workflow in `README.md`, and also:

- Update the **Release Defaults** table in `platform/component_versions.md` of the new version and of `development`. Take the values from `paas/prokube/base/paas_version_cm.yaml` in `prokube-release` at the release tag, and change the release number in the sentence above the table.

## Legacy Docs Redirects

The old docs host `docs.prokube.ai` (MkDocs, retired) answers every request with a 301 to `prokube.ai/docs/`. The load balancer URL map for it is generated by `scripts/legacy_docs_url_map.mjs` from `PAGE_MAP`, an old-page-to-new-page table.

Keep it current:

- The redirect targets follow `latestReleasedVersion` in `docs/.vitepress/versions.ts` automatically. CI (`Check legacy docs redirects`) fails if a target page does not exist in that version.
- When you rename, move, or delete a page, update its `PAGE_MAP` targets in the same PR. Run `node --test scripts/legacy_docs_url_map.test.mjs`.
- When you cut a release, the redirects move to the new version after the URL map is re-imported. Ask the user before importing, because importing changes production:

  ```bash
  node scripts/legacy_docs_url_map.mjs > /tmp/legacy-docs-url-map.yaml
  gcloud compute url-maps validate --global --source=/tmp/legacy-docs-url-map.yaml
  gcloud compute url-maps import web-map-http --global --source=/tmp/legacy-docs-url-map.yaml
  ```

- Also update `DOCS_PREFIX_REDIRECTS` and `DOCS_CURRENT_VERSION` in `pk-website/scripts/legacy-redirects.mjs`. That map forwards root-relative sidebar links such as `/1.10/mlops/mlflow.html` to `/docs/1.10/...` on prokube.ai.
- The load balancers are classic Application Load Balancers: use only `prefixMatch` and `fullPathMatch`. `pathTemplateMatch` passes validation but has no effect, and `regexMatch` is rejected.

## Local Commands

Use these from the repository root:

```bash
npm run dev
npm run build
npm run preview
```

Build output is written to:

```text
docs/.vitepress/dist
```

Run `npm run build` before committing changes to VitePress config, theme files, navigation, or content that may affect the site build.

## Editing Rules

- Make the smallest correct change.
- Preserve the existing VitePress structure and visual direction.
- Add pages to the sidebar/nav when they become part of the public docs flow.
- Use Markdown features supported by VitePress.
- Prefer relative links that work with the `/docs/` base path and current `.html` link style.
- Keep examples copy-pasteable and avoid placeholders where real safe examples are possible.
- Do not change package dependencies with ad-hoc commands unless the task requires it.
- If dependencies change, commit `package.json` and `package-lock.json` together.
- Do not commit generated build output from `docs/.vitepress/dist` unless explicitly requested.

## Issue Workflow

When working from a GitHub issue:

- Read the full issue before making changes.
- Check whether it is blocked by another open issue before starting.
- Claim the issue only when you are ready to work on it.
- If blocked, leave a clear issue comment describing the blocker and what decision is needed.
- Do not manually close issues that should be closed by a PR; use `Closes #<number>` in the PR body.

## Legacy Material

Legacy docs and related repos may be used to understand product behavior, terminology, and screenshots.

When using legacy material:

- Validate that the behavior still applies.
- Adapt content to this site's structure and voice.
- Replace outdated tooling, commands, screenshots, or terminology.
- Do not preserve legacy page structure just because it exists.
