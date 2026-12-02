import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function loadEmail(send) {
  const source = readFileSync(new URL("../src/lib/mpu/email.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const testModule = { exports: {} };
  const requireMock = (name) => {
    if (name === "server-only") return {};
    if (name === "resend") return { Resend: class { emails = { send }; } };
    if (name === "@/lib/mpu/pricing") return { formatMpuPrice: (amount) => `${amount} EUR` };
    throw new Error(`Unexpected module: ${name}`);
  };
  runInNewContext(code, { module: testModule, exports: testModule.exports, require: requireMock, process: { env: { RESEND_API_KEY: "test", RESEND_FROM_EMAIL: "school@example.test", MPU_ADMIN_EMAIL: "admin@example.test" } }, console, Buffer, Intl, Date, setTimeout: (callback) => callback() });
  return testModule.exports;
}

test("admin email contains escaped details and both image attachments", async () => {
  let sent;
  const email = loadEmail(async (payload) => { sent = payload; return { data: { id: "test-id" }, error: null }; });
  const data = { reference: "MPU-TEST-123", firstName: "Test", lastName: "<Nom>", email: "client@example.test", phone: "+49123456789", birthDate: "1990-03-15", birthPlace: "Berlin", categories: ["BE"], totalPrice: 1550, createdAt: "2026-12-02T12:00:00Z", reasons: ["OTHER"], otherReason: "Motif & détail", photo: { data: Buffer.from("photo"), mimeType: "image/jpeg" }, signature: { data: Buffer.from("signature"), mimeType: "image/png" } };
  const result = await email.sendMpuAdminNotification(data);
  assert.equal(result.success, true);
  assert.match(sent.html, /&lt;Nom&gt;/);
  assert.match(sent.html, /Motif &amp; détail/);
  assert.match(sent.html, /15\.03\.1990/);
  assert.equal(sent.attachments.length, 2);
  assert.equal(sent.attachments[0].filename, "passfoto.jpg");
  assert.equal(sent.attachments[1].filename, "unterschrift.png");
});

test("a temporary provider rejection is retried before confirmation", async () => {
  let calls = 0;
  const email = loadEmail(async () => ++calls === 1 ? { data: null, error: { statusCode: 429, name: "rate_limit_exceeded" } } : { data: { id: "test-id" }, error: null });
  const result = await email.sendMpuClientConfirmation({ reference: "MPU-TEST-123", firstName: "Test", lastName: "Client", email: "client@example.test", categories: ["B"], totalPrice: 1700, createdAt: "2026-12-02T12:00:00Z" });
  assert.equal(result.success, true);
  assert.equal(calls, 2);
});
