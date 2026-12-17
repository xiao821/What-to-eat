import test from "node:test";
import assert from "node:assert/strict";

test("diagnostics retain recent successes and failures without credentials or record content", async () => {
  process.env.NODE_ENV = "production";
  const storage = new Map();
  let nextResponse = { statusCode: 200, data: [], header: { "Server-Timing": "auth;dur=12, worker;dur=25" } };
  globalThis.uni = {
    getStorageSync: (key) => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
    setStorage: ({ key, data }) => storage.set(key, data),
    getSystemInfoSync: () => ({ platform: "android", system: "Android 15", appVersion: "0.3.3", deviceId: "private-device-id" }),
    request: (options) => {
      if (nextResponse) options.success(nextResponse);
      else options.fail({ errMsg: "request:fail timeout" });
    },
  };
  const { request, exportApiTimings, setToken } = await import("../uniapp/lib/api.js");
  setToken("private-token");
  await request("/records/private-record-id/images?private_query=secret", {
    method: "POST", data: { notes: "private-notes" },
  });
  let report = JSON.parse(exportApiTimings());
  assert.equal(report.requests[0].path, "/records/:id/images");
  assert.equal(report.requests[0].server_timing, nextResponse.header["Server-Timing"]);
  assert.ok(report.requests[0].duration_ms >= 0);
  for (const secret of ["private-token", "private-record-id", "private_query", "private-notes", "private-device-id"]) {
    assert.equal(exportApiTimings().includes(secret), false);
  }
  nextResponse = null;
  await assert.rejects(request("/categories"), /连接超时/);
  report = JSON.parse(exportApiTimings());
  assert.equal(report.requests.at(-1).status, "network_error");
  nextResponse = { statusCode: 500, data: {} };
  await assert.rejects(request("/wheels"), /HTTP 500/);
  assert.equal(JSON.parse(exportApiTimings()).requests.at(-1).status, 500);
  nextResponse = { statusCode: 200, data: [] };
  for (let i = 0; i < 205; i++) await request("/records", { force: true });
  assert.equal(JSON.parse(exportApiTimings()).count, 200);
});
