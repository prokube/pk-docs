import assert from "node:assert/strict";
import test from "node:test";
import {
  OLD_VERSIONS,
  PAGE_MAP,
  generateUrlMap,
  latestReleasedVersion,
  missingTargets,
} from "./legacy_docs_url_map.mjs";

test("every redirect target exists in the latest released version", () => {
  assert.deepEqual(missingTargets(), []);
});

test("redirects point to the latest released version", () => {
  const version = latestReleasedVersion();
  const map = generateUrlMap();
  const rules = map.pathMatchers[0].routeRules;
  assert.equal(rules.length, Object.keys(PAGE_MAP).length);
  for (const rule of rules) {
    assert.match(rule.urlRedirect.pathRedirect, new RegExp(`^/docs/${version.replace(".", "\\.")}/`));
    assert.equal(rule.matchRules.length, OLD_VERSIONS.length);
  }
});

test("only match types supported by classic load balancers are used", () => {
  const map = generateUrlMap();
  for (const rule of map.pathMatchers[0].routeRules) {
    for (const match of rule.matchRules) {
      assert.deepEqual(Object.keys(match), ["prefixMatch"]);
      assert.ok(match.prefixMatch.endsWith("/"), match.prefixMatch);
    }
  }
  const priorities = map.pathMatchers[0].routeRules.map((rule) => rule.priority);
  assert.equal(new Set(priorities).size, priorities.length);
});
