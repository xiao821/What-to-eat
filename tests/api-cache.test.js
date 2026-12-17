import test from "node:test";
import assert from "node:assert/strict";

async function setup(name) {
  process.env.NODE_ENV = "production";
  const storage = new Map();
  const files = new Set();
  const calls = [];
  let downloads = 0;
  let category = "面";
  const headers = { "X-Foodnote-Timing": "auth;dur=10, db;dur=20, worker;dur=30", "Server-Timing": "cfWorker;dur=40" };
  globalThis.uni = {
    getStorageSync: (key) => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
    removeStorageSync: (key) => storage.delete(key),
    setStorage: ({ key, data }) => storage.set(key, data),
    getSystemInfoSync: () => ({}),
    request: (options) => {
      calls.push(options);
      const path = options.url.replace("https://eat.211508.xyz", "");
      let data = [];
      if (options.method === "PATCH") category = options.data.name;
      if (path === "/categories") data = [{ id: "c", name: category }];
      if (path.startsWith("/records")) data = [{ id: "r", category_name: category }];
      queueMicrotask(() => options.success({ statusCode: 200, data, header: headers }));
    },
    getFileInfo: ({ filePath, success, fail }) => files.has(filePath) ? success({ size: 50 }) : fail({}),
    downloadFile: (options) => {
      downloads++;
      const filePath = `/tmp/photo-${downloads}.jpg`;
      files.add(filePath);
      let receiveHeaders;
      queueMicrotask(() => {
        receiveHeaders?.({ header: headers });
        options.success({ statusCode: 200, tempFilePath: filePath });
      });
      return { onHeadersReceived: (callback) => { receiveHeaders = callback; } };
    },
  };
  const api = await import(`../uniapp/lib/api.js?${name}`);
  api.setToken("user-a");
  return { api, calls, files, downloads: () => downloads };
}

test("shared pages reuse categories and records, force refresh bypasses cache, writes invalidate related reads", async () => {
  const { api, calls } = await setup("lists");
  const [first, second] = await Promise.all([api.request("/categories"), api.request("/categories")]);
  assert.equal(calls.length, 1);
  first[0].name = "page changed";
  assert.equal(second[0].name, "面");
  await api.request("/records?limit=200");
  await api.request("/categories");
  await api.request("/records?limit=200");
  assert.equal(calls.length, 2);
  await api.request("/records?limit=200", { force: true });
  assert.equal(calls.length, 3);
  await api.request("/categories/c", { method: "PATCH", data: { name: "粉面" } });
  assert.equal(api.cachedResponse("/records?limit=200"), undefined);
  assert.equal((await api.request("/records?limit=200"))[0].category_name, "粉面");
  assert.equal((await api.request("/categories"))[0].name, "粉面");
  assert.equal(calls.length, 6);
  api.clearToken();
  assert.equal(api.cachedResponse("/records?limit=200"), undefined);
});

test("App thumbnails and preview share a private file, missing files redownload, deleting invalidates images", async () => {
  const { api, files, downloads } = await setup("photos");
  globalThis.plus = {};
  try {
    const [thumbnail, preview] = await Promise.all([api.privateImage("photo"), api.privateImageFile("photo")]);
    assert.equal(thumbnail, preview);
    assert.equal(downloads(), 1);
    assert.equal(await api.privateImageFile("photo"), preview);
    assert.equal(downloads(), 1);
    files.delete(preview);
    assert.notEqual(await api.privateImageFile("photo"), preview);
    assert.equal(downloads(), 2);
    await api.request("/images/photo", { method: "DELETE" });
    await api.privateImageFile("photo");
    assert.equal(downloads(), 3);
    const report = JSON.parse(api.exportApiTimings());
    assert.equal(report.requests[0].server_timing, "auth;dur=10, db;dur=20, worker;dur=30");
    assert.equal(report.requests[0].transport, "download");
    assert.ok(report.cache.joined >= 1);
  } finally { delete globalThis.plus; }
});

test("an old request returning 401 cannot log out a newly signed-in account", async () => {
  const { api, calls } = await setup("session");
  uni.request = (options) => calls.push(options);
  const old = api.request("/categories");
  const rejected = assert.rejects(old, /登录状态已变化/);
  await Promise.resolve();
  api.setToken("user-b");
  calls[0].success({ statusCode: 401, data: {} });
  await rejected;
  assert.equal(api.getToken(), "user-b");
  assert.equal(api.cachedResponse("/categories"), undefined);
});

test("an App download with an unimplemented header callback still loads and caches the photo", async () => {
  const { api, files } = await setup("unsupported-headers");
  uni.downloadFile = (options) => {
    files.add("/tmp/native-photo.jpg");
    queueMicrotask(() => options.success({ statusCode: 200, tempFilePath: "/tmp/native-photo.jpg" }));
    return { onHeadersReceived: () => { throw new Error("Method not implemented."); } };
  };
  assert.equal(await api.privateImageFile("native"), "/tmp/native-photo.jpg");
  assert.equal(await api.privateImageFile("native"), "/tmp/native-photo.jpg");
  assert.equal(JSON.parse(api.exportApiTimings()).requests[0].server_timing, "unavailable");
});
