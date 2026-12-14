#!/usr/bin/env node
// URL map for the legacy docs host docs.prokube.ai (MkDocs/mike, retired).
// Every request is answered with a 301 to the matching page under
// https://prokube.ai/docs/<latestReleasedVersion>/, or to /docs/.
//
// Usage:
//   node scripts/legacy_docs_url_map.mjs           print the URL map (JSON, valid YAML)
//   node scripts/legacy_docs_url_map.mjs --check   fail if a redirect target page is missing
//
// The target version is read from docs/.vitepress/versions.ts, so a docs
// release moves the redirects along. Apply with:
//   gcloud compute url-maps validate --global --source=<file>
//   gcloud compute url-maps import web-map-http --global --source=<file>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MOVED = "MOVED_PERMANENTLY_DEFAULT";
const NEW_HOST = "prokube.ai";
const OLD_HOST = "docs.prokube.ai";

export const URL_MAP_NAME = "web-map-http";
export const BACKEND = "https://www.googleapis.com/compute/v1/projects/prokube-internal/global/backendBuckets/web-backend-bucket";

// Path prefixes of the old site: mike versions, plus "" for unversioned
// links such as /user_docs/minio/index.html. v1.9.0 never existed but
// is linked from search results.
export const OLD_VERSIONS = [
  "latest", "v1.9.0", "v1.8.0", "v1.7.0", "v1.6.2", "v1.6.1", "v1.6.0",
  "v1.5.0", "v1.4.0", "v1.3.1", "v1.3.0", "v1.2.0", "",
];

// Old "<section>/<page>" -> new page, relative to docs/versions/<version>/,
// without ".md". A trailing "/" means the section index. Old pages that are
// not listed redirect to /docs/.
export const PAGE_MAP = {
  "admin_docs/alertmanager": "platform/observability",
  "admin_docs/backups": "admin/backup_restore",
  "admin_docs/cli": "admin/",
  "admin_docs/data_storage_overview": "admin/storage",
  "admin_docs/database_overview": "platform/databases",
  "admin_docs/database_postgresql": "platform/databases",
  "admin_docs/database_timescaleDB": "platform/databases",
  "admin_docs/debugging": "admin/operations_runbooks",
  "admin_docs/gettingstarted": "admin/installation",
  "admin_docs/gitlab": "admin/operations_runbooks",
  "admin_docs/gpu": "admin/gpu",
  "admin_docs/grafana": "platform/observability",
  "admin_docs/iam_access_management": "admin/user_management",
  "admin_docs/iam_configuration": "admin/identity_providers",
  "admin_docs/iam_external_idp_setup": "admin/identity_providers",
  "admin_docs/iam_faq": "admin/user_management",
  "admin_docs/iam_initial_setup": "admin/user_management",
  "admin_docs/iam_overview": "admin/user_management",
  "admin_docs/iam_user_management": "admin/user_management",
  "admin_docs/installation": "admin/installation",
  "admin_docs/kubernetes": "platform/kubernetes",
  "admin_docs/loki": "platform/observability",
  "admin_docs/maintenance": "admin/operations_runbooks",
  "admin_docs/maintenance_misc": "admin/operations_runbooks",
  "admin_docs/mayastor": "admin/storage",
  "admin_docs/microk8s_configuration": "admin/installation",
  "admin_docs/microk8s_etcd": "admin/operations_runbooks",
  "admin_docs/microk8s_overview": "admin/installation",
  "admin_docs/minio": "admin/storage",
  "admin_docs/minio_administration": "admin/storage",
  "admin_docs/minio_faq": "admin/storage",
  "admin_docs/minio_overview": "admin/storage",
  "admin_docs/mlflow": "mlops/mlflow",
  "admin_docs/model_serving": "mlops/model_serving",
  "admin_docs/monitoring_overview": "platform/observability",
  "admin_docs/notebooks": "labs/",
  "admin_docs/openebs": "admin/storage",
  "admin_docs/postgresql": "platform/databases",
  "admin_docs/prometheus": "platform/observability",
  "admin_docs/requirements": "admin/installation",
  "admin_docs/storage_providers_overview": "admin/storage",
  "admin_docs/upgrading": "admin/upgrading",
  "admin_docs/user_management": "admin/user_management",
  "dev_docs/authentication_integration": "admin/application_authentication",
  "dev_docs/networking_application_integration": "admin/application_networking",
  "dev_docs/storage_classes": "admin/storage",
  "examples/kfp_cookbook": "mlops/pipelines",
  "user_docs/auto_ml": "mlops/hyperparameter_tuning",
  "user_docs/component_versions": "platform/component_versions",
  "user_docs/data_storage_overview": "platform/file_storage",
  "user_docs/hyperparameter_tuning": "mlops/hyperparameter_tuning",
  "user_docs/kubernetes": "platform/kubernetes",
  "user_docs/minio": "platform/file_storage",
  "user_docs/mlflow": "mlops/mlflow",
  "user_docs/model_serving": "mlops/model_serving",
  "user_docs/model_serving_autoscaling": "mlops/model_serving_autoscaling",
  "user_docs/model_serving_examples": "mlops/model_serving",
  "user_docs/model_serving_faq": "mlops/model_serving",
  "user_docs/model_serving_knative": "mlops/knative",
  "user_docs/model_serving_overview": "mlops/model_serving",
  "user_docs/model_serving_version_matching": "mlops/model_serving",
  "user_docs/notebooks": "labs/",
  "user_docs/notebooks_build_images": "labs/custom_notebooks",
  "user_docs/notebooks_devcontainers": "labs/custom_notebooks",
  "user_docs/notebooks_podmanshell": "labs/",
  "user_docs/persistent_volumes": "platform/file_storage",
  "user_docs/pipelines": "mlops/pipelines",
  "user_docs/postgresql": "platform/databases",
  "user_docs/user_management": "admin/user_management",
};

export function latestReleasedVersion(root = ROOT) {
  const source = fs.readFileSync(path.join(root, "docs/.vitepress/versions.ts"), "utf8");
  const match = source.match(/latestReleasedVersion\s*=\s*['"]([^'"]+)['"]/);
  if (!match) throw new Error("latestReleasedVersion not found in docs/.vitepress/versions.ts");
  return match[1];
}

function targetUrlPath(version, page) {
  return page.endsWith("/") ? `/docs/${version}/${page}` : `/docs/${version}/${page}.html`;
}

export function missingTargets(version = latestReleasedVersion(), root = ROOT) {
  return Object.entries(PAGE_MAP)
    .filter(([, page]) => {
      const file = page.endsWith("/") ? `${page}index.md` : `${page}.md`;
      return !fs.existsSync(path.join(root, "docs/versions", version, file));
    })
    .map(([oldPage, page]) => `${oldPage} -> ${page}`);
}

export function generateUrlMap(version = latestReleasedVersion()) {
  const redirectTo = (pathRedirect) => ({
    hostRedirect: NEW_HOST,
    pathRedirect,
    httpsRedirect: true,
    redirectResponseCode: MOVED,
    stripQuery: true,
  });

  // Classic load balancers support prefixMatch but not pathTemplateMatch or
  // regexMatch, so each old page lists one prefix per old version.
  const routeRules = Object.entries(PAGE_MAP).map(([oldPage, page], index) => ({
    priority: index + 1,
    matchRules: OLD_VERSIONS.map((oldVersion) => ({
      prefixMatch: oldVersion ? `/${oldVersion}/${oldPage}/` : `/${oldPage}/`,
    })),
    urlRedirect: redirectTo(targetUrlPath(version, page)),
  }));

  const test = (urlPath, target) => ({
    host: OLD_HOST,
    path: urlPath,
    expectedOutputUrl: `https://${NEW_HOST}${target}`,
    expectedRedirectResponseCode: 301,
  });

  return {
    name: URL_MAP_NAME,
    defaultService: BACKEND,
    hostRules: [{ hosts: [OLD_HOST], pathMatcher: "legacy-docs" }],
    pathMatchers: [{
      name: "legacy-docs",
      defaultUrlRedirect: redirectTo("/docs/"),
      routeRules,
    }],
    tests: [
      test("/", "/docs/"),
      test("/latest/user_docs/mlflow/", targetUrlPath(version, "mlops/mlflow")),
      test("/v1.9.0/admin_docs/gpu/?q=", targetUrlPath(version, "admin/gpu")),
      test("/v1.6.2/admin_docs/maintenance/gitlab.md", targetUrlPath(version, "admin/operations_runbooks")),
      test("/user_docs/minio/index.html", targetUrlPath(version, "platform/file_storage")),
      test("/latest/user_docs/dask/", "/docs/"),
    ],
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--check")) {
    const missing = missingTargets();
    if (missing.length) {
      console.error(`Redirect targets missing in docs/versions/${latestReleasedVersion()}/:\n  ${missing.join("\n  ")}`);
      console.error("Update PAGE_MAP in scripts/legacy_docs_url_map.mjs.");
      process.exit(1);
    }
    console.log(`All ${Object.keys(PAGE_MAP).length} legacy redirect targets exist in ${latestReleasedVersion()}.`);
  } else {
    console.log(JSON.stringify(generateUrlMap(), null, 2));
  }
}
