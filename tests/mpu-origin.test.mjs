import { test } from "node:test";
import assert from "node:assert/strict";
import { isAllowedMpuOrigin } from "../src/lib/mpu/origin.ts";

test("permits the public origin behind a proxy", () => {
  assert.equal(isAllowedMpuOrigin("https://fahrschule-taym.de", "same-origin", { production: true }), true);
});

test("rejects cross-site, missing, malformed and unapproved origins", () => {
  const config = { production: true };
  for (const origin of [null, "null", "https://example.invalid", "https://fahrschule-taym.de.evil.invalid", "https://fahrschule-taym.de/"]) {
    assert.equal(isAllowedMpuOrigin(origin, null, config), false);
  }
  assert.equal(isAllowedMpuOrigin("https://fahrschule-taym.de", "cross-site", config), false);
  assert.equal(isAllowedMpuOrigin("http://localhost:3000", "same-origin", config), false);
});

test("allows configured HTTPS domains and local development only", () => {
  assert.equal(isAllowedMpuOrigin("https://example.org", "same-origin", { production: true, appUrl: "https://example.org/path" }), true);
  assert.equal(isAllowedMpuOrigin("http://example.org", "same-origin", { production: true, appUrl: "http://example.org" }), false);
  assert.equal(isAllowedMpuOrigin("http://localhost:3000", "same-origin", { production: false }), true);
});
