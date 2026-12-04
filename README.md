# prokube.ai Docs

This repository contains a VitePress prototype for the public prokube.ai documentation site.

The intended model is:

- New product documentation lives here.
- Existing documentation remains available at [docs.prokube.ai](https://docs.prokube.ai/) while sections are rewritten.
- Do not copy legacy pages into this tree. Add native pages as they are rewritten.
- The generated site is static and can be deployed to a Google Cloud Storage bucket under `/docs/`.

## Local Preview

Install dependencies:

```bash
npm install
```

Run a local dev server:

```bash
npm run dev
```

Build the static site:

```bash
npm run build
```

The build output is written to `docs/.vitepress/dist`.

## Base Path

The default base path is `/docs/`. Override it for local experiments with:

```bash
VITEPRESS_BASE=/ npm run build
```

## Versioned Docs

This site uses `vitepress-versioning-plugin` for documentation versions.

- Full version snapshots live under `docs/versions/<version>/` and publish under `/docs/<version>/`.
- The full docs trees are currently `docs/versions/development/`, `docs/versions/1.10/`, and `docs/versions/1.9/`.
- The version selector lists `/docs/development/`, `/docs/1.10/`, `/docs/1.9/`, and a link for versions 1.8 and earlier at `https://docs.prokube.ai/`.
- When switching versions, the selector keeps the current page path if that page exists in the target version, for example `/docs/development/labs/` switches to `/docs/1.10/labs/`.
- `/docs/latest/` is an unlisted redirect-only alias to the latest released version, currently `/docs/1.10/`.
- `/docs/` redirects to the latest released version, currently `/docs/1.10/`.
- The sidebar is defined once in `docs/.vitepress/sidebar.ts`; version-specific sidebar links are generated from that shared definition.
- The sidebar has an MLOps/AgentOps switcher like pkui. A top-level section with a `product` shows only while that product is selected; a `product` on an entry inside a shared section adds a product tag instead. Product assignment follows pkui.
- Store screenshots and image diagrams in the public `gs://prokube-docs-pictures/pk-docs/` bucket and reference them by absolute URL, so every version can share them. See `AGENTS.md` for the upload workflow.
- Keep the logos and favicon under `docs/public/_static/`.

Run `npm run build` after adding or changing a version.

### Release Workflow

When publishing a new release, copy the current development snapshot into a new release version and update the redirects.

For example, to release `2.0` from `development`:

```bash
cp -R docs/versions/development docs/versions/2.0
```

Then update:

- `docs/.vitepress/versions.ts`: add the new release to the visible versions and update the latest release.
- `docs/.vitepress/sidebar.ts`: add the new release to the `versions` list of entries that exist in it.
- `docs/index.md`: change the root redirect from `./1.10/` to the new latest release, for example `./2.0/`.
- `docs/versions/latest/index.md`: change the alias redirect from `../1.10/` to the new latest release, for example `../2.0/`.
- this README: update the current latest release references.
- the legacy redirects: re-import the `docs.prokube.ai` URL map so it points to the new release, and add the version prefix in `pk-website/scripts/legacy-redirects.mjs`. See "Legacy Docs Redirects" in `AGENTS.md`.

Keep editing unreleased docs under `docs/versions/development/` after the release is cut.

### MCP documentation mirror

The deployment workflow stages the Markdown from `docs/versions/` alongside the
generated site. After Cloud Build publishes the production website from
`gh-pages-main`, it mirrors those sources to `gs://pk-docs-text-based-public/`
for docs-mcp-server. Staging deployments do not update this bucket. The publishing
service account needs `roles/storage.objectUser` and `roles/storage.bucketViewer`
on the MCP bucket. Object access permits mirroring; bucket metadata read access
is required by `gcloud storage rsync`. Scope both grants to that bucket.

Each edition becomes a top-level bucket folder; the redirect-only `latest` alias,
hidden files, and non-Markdown assets are excluded. The bucket is a dedicated
mirror: publishing deletes objects absent from the production sources. Markdown
staging fails for empty editions, missing development/release editions, or symlinks.
The staged sources are excluded from the website upload.

Check the `publish-mcp-markdown` step of the `pk-docs-main` Cloud Build trigger
after a release. Running docs-mcp-server pods must rebootstrap to load new sources;
publishing the bucket does not refresh their embedded indexes automatically.
