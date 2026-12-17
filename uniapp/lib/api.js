import { SessionCache } from "./session-cache.js";

export const API_BASE = "https://eat.211508.xyz";
const responseCache = new SessionCache({ maxEntries: 16, maxBytes: 2 * 1024 * 1024 });
const imageCache = new SessionCache({ maxEntries: 64, maxBytes: 6 * 1024 * 1024 });
const cachePolicy = (path) => {
  if (path === "/categories") return { ttl: 5 * 60_000, maxAge: 15 * 60_000 };
  if (path === "/wheels") return { ttl: 60_000, maxAge: 5 * 60_000 };
  if (/^\/records(?:\?|$)/.test(path)) return { ttl: 15_000, maxAge: 5 * 60_000 };
  return null;
};
const imagePolicy = { ttl: 5 * 60_000 };
const TOKEN_KEY = "chi-le-me-session";
const TIMING_KEY = "chi-le-me-api-timings";
const TIMING_LIMIT = 200;
let timingEntries;
let timingSaveTimer;

function readTimings() {
  if (!timingEntries) {
    try {
      const stored = uni.getStorageSync(TIMING_KEY);
      timingEntries = Array.isArray(stored) ? stored.slice(-TIMING_LIMIT) : [];
    } catch {
      timingEntries = [];
    }
  }
  return timingEntries;
}

function safePath(path) {
  return path
    .split("?")[0]
    .replace(/\/(records|categories|images|wheels|wheel-items)\/[^/]+/g, "/$1/:id");
}

function readHeader(headers, name) {
  const key = Object.keys(headers || {}).find((key) => key.toLowerCase() === name);
  return key ? String(headers[key]) : "";
}

function serverTiming(headers) {
  return readHeader(headers, "x-foodnote-timing") || readHeader(headers, "server-timing");
}

function recordTiming({ method, path, startedAt, statusCode, headers, transport = "request" }) {
  const entry = {
    time: new Date().toISOString(),
    method,
    path: safePath(path),
    duration_ms: Date.now() - startedAt,
    status: statusCode ?? "network_error",
    transport,
    server_timing: serverTiming(headers) || "unavailable",
    cf_ray: readHeader(headers, "cf-ray") || undefined,
    backend_release: readHeader(headers, "x-foodnote-release") || undefined,
  };
  try {
    timingEntries = [...readTimings(), entry].slice(-TIMING_LIMIT);
    clearTimeout(timingSaveTimer);
    timingSaveTimer = setTimeout(() => {
      uni.setStorage({ key: TIMING_KEY, data: timingEntries, fail: () => {} });
    }, 300);
  } catch {}
  if (process.env.NODE_ENV !== "production") console.info("[api]", entry);
}

export function exportApiTimings() {
  try {
    const entries = readTimings();
    let system = {};
    try { system = uni.getSystemInfoSync(); } catch {}
    return JSON.stringify(
      {
        app: "吃了没",
        diagnostics_version: 2,
        platform: system.platform,
        system: system.system,
        app_version: system.appVersion,
        exported_at: new Date().toISOString(),
        count: entries.length,
        cache: Object.fromEntries(Object.keys(responseCache.stats).map((key) => [key, responseCache.stats[key] + imageCache.stats[key]])),
        requests: entries,
      },
      null,
      2,
    );
  } catch {
    return JSON.stringify({ app: "吃了没", count: 0, requests: [] }, null, 2);
  }
}

export function getToken() {
  try {
    return uni.getStorageSync(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}
export function setToken(token) {
  uni.setStorageSync(TOKEN_KEY, token);
  responseCache.select(token);
  imageCache.select(token);
}
export function clearToken() {
  uni.removeStorageSync(TOKEN_KEY);
  responseCache.select("");
  imageCache.select("");
}

export function cachedResponse(path) {
  return responseCache.read(getToken(), path)?.data;
}

function invalidateAfterWrite(path, method) {
  const root = path.split("/")[1];
  responseCache.invalidate((key) => {
    if (root === "categories") return key === "/categories" || key.startsWith("/records");
    if (root === "wheels" || root === "wheel-items") return key === "/wheels";
    if (root === "images" || (root === "records" && method === "DELETE")) {
      return key.startsWith("/records") || key.startsWith("image:") || key.startsWith("file:");
    }
    return root === "records" && key.startsWith("/records");
  });
  if (root === "images" || (root === "records" && method === "DELETE")) {
    imageCache.invalidate(() => true);
  }
}

export async function request(path, options = {}) {
  const { method = "GET", auth = true, force = false, cache = true } = options;
  const session = getToken();
  responseCache.select(session);
  const policy = method === "GET" && auth && session && cache && cachePolicy(path);
  if (policy) {
    return responseCache.load(session, path, () => networkRequest(path, options, session), { ...policy, force });
  }
  const data = await networkRequest(path, options, session);
  if (auth && method !== "GET") invalidateAfterWrite(path, method);
  return data;
}

function networkRequest(
  path,
  { method = "GET", data, auth = true, timeout = 20000 } = {},
  session,
) {
  return new Promise((resolve, reject) => {
    if (auth && session !== getToken()) {
      reject(new Error("登录状态已变化，请重新打开页面。"));
      return;
    }
    const header = { "content-type": "application/json" };
    if (auth && session) header.authorization = `Bearer ${session}`;
    const startedAt = Date.now();
    const logTiming = (response) =>
      recordTiming({
        method,
        path,
        startedAt,
        statusCode: response?.statusCode,
        headers: response?.header,
      });
    uni.request({
      url: `${API_BASE}${path}`,
      method,
      data,
      header,
      timeout,
      success(response) {
        logTiming(response);
        if (auth && session !== getToken()) {
          reject(new Error("登录状态已变化，请重新打开页面。"));
          return;
        }
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data);
          return;
        }
        const body = response.data || {};
        if (response.statusCode === 401) {
          if (auth) clearToken();
          reject(
            new Error(auth ? "登录已失效，请重新登录。" : "邮箱或密码不正确。"),
          );
          return;
        }
        const message = body.error || `请求失败（HTTP ${response.statusCode}）`;
        reject(new Error(message));
      },
      fail(error) {
        logTiming();
        const message = error.errMsg || "";
        if (/timeout/i.test(message))
          reject(new Error("连接超时，请检查网络后重试。"));
        else
          reject(
            new Error(
              `无法连接服务器。请检查手机网络，API：${API_BASE}。${message}`,
            ),
          );
      },
    });
  });
}

export function uploadImage(recordId, filePath) {
  const path = `/records/${recordId}/images`;
  const session = getToken();
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    uni.uploadFile({
      url: `${API_BASE}${path}`,
      filePath,
      name: "file",
      header: { authorization: `Bearer ${session}` },
      timeout: 30000,
      success(response) {
        recordTiming({
          method: "POST",
          path,
          startedAt,
          transport: "upload",
          statusCode: response.statusCode,
          headers: response.header,
        });
        if (session !== getToken()) {
          reject(new Error("登录状态已变化，请重新打开页面。"));
          return;
        }
        let body = {};
        try {
          body = JSON.parse(response.data || "{}");
        } catch {}
        if (response.statusCode >= 200 && response.statusCode < 300) {
          invalidateAfterWrite(path, "POST");
          resolve(body);
        } else
          reject(
            new Error(
              body.error || `图片上传失败（HTTP ${response.statusCode}）`,
            ),
          );
      },
      fail(error) {
        recordTiming({ method: "POST", path, startedAt, transport: "upload" });
        reject(new Error(`图片上传失败：${error.errMsg || "网络异常"}`));
      },
    });
  });
}

// Keep private pictures behind the same session checks as records. Never put
// session tokens in image URLs or make the R2 bucket public for thumbnails.
export function privateImage(id) {
  // #ifdef APP-PLUS
  if (typeof plus !== "undefined") return privateImageFile(id);
  // #endif
  const session = getToken();
  return imageCache.load(session, `image:${id}`, () => fetchPrivateImage(id, session), imagePolicy);
}

function fetchPrivateImage(id, session) {
  const path = `/images/${id}`;
  return new Promise((resolve, reject) => {
    if (session !== getToken()) {
      reject(new Error("登录状态已变化，请重新打开页面。"));
      return;
    }
    const startedAt = Date.now();
    uni.request({
      url: `${API_BASE}${path}`,
      method: "GET",
      responseType: "arraybuffer",
      header: { authorization: `Bearer ${session}` },
      timeout: 20000,
      success(response) {
        recordTiming({
          method: "GET",
          path,
          startedAt,
          statusCode: response.statusCode,
          headers: response.header,
        });
        if (session !== getToken()) {
          reject(new Error("登录状态已变化，请重新打开页面。"));
          return;
        }
        if (response.statusCode !== 200) {
          if (response.statusCode === 401) clearToken();
          reject(new Error("照片暂时无法读取"));
          return;
        }
        const headers = response.header || {};
        const type =
          headers["content-type"] || headers["Content-Type"] || "image/jpeg";
        resolve(
          `data:${type};base64,${uni.arrayBufferToBase64(response.data)}`,
        );
      },
      fail: () => {
        recordTiming({ method: "GET", path, startedAt });
        reject(new Error("照片加载失败，请稍后重试"));
      },
    });
  });
}

// Native uni.previewImage expects a local file path or an ordinary image URL;
// the authenticated thumbnail data URL is not a portable App preview source.
// Download each private image with the session header and pass its temporary
// file path to the platform previewer.
export async function privateImageFile(id) {
  const session = getToken();
  const key = `file:${id}`;
  const cached = imageCache.read(session, key);
  if (cached?.fresh) {
    const exists = await new Promise((resolve) => {
      try {
        if (typeof uni.getFileInfo !== "function") { resolve(false); return; }
        uni.getFileInfo({ filePath: cached.data, success: () => resolve(true), fail: () => resolve(false) });
      } catch { resolve(false); }
    });
    if (session !== getToken()) throw new Error("登录状态已变化，请重新打开页面。");
    if (!exists) imageCache.invalidate((candidate) => candidate === key);
  }
  return imageCache.load(session, key, () => downloadPrivateImage(id, session), imagePolicy);
}

function downloadPrivateImage(id, session) {
  const path = `/images/${id}`;
  return new Promise((resolve, reject) => {
    if (session !== getToken()) {
      reject(new Error("登录状态已变化，请重新打开页面。"));
      return;
    }
    const startedAt = Date.now();
    let responseHeaders;
    const task = uni.downloadFile({
      url: `${API_BASE}${path}`,
      header: { authorization: `Bearer ${session}` },
      timeout: 30000,
      success(response) {
        recordTiming({ method: "GET", path, startedAt, statusCode: response.statusCode, transport: "download", headers: response.header || responseHeaders });
        if (session !== getToken()) {
          reject(new Error("登录状态已变化，请重新打开页面。"));
          return;
        }
        if (response.statusCode === 200 && response.tempFilePath) {
          resolve(response.tempFilePath);
        } else {
          if (response.statusCode === 401) clearToken();
          reject(new Error("照片暂时无法读取"));
        }
      },
      fail: (error) => {
        recordTiming({ method: "GET", path, startedAt, transport: "download" });
        reject(new Error(`照片加载失败：${error.errMsg || "网络异常"}`));
      },
    });
    if (typeof task?.onHeadersReceived === "function") {
      // Some App runtimes expose this method but throw "not implemented".
      try { task.onHeadersReceived((response) => { responseHeaders = response.header; }); }
      catch { /* Timing support must never prevent a photo from loading. */ }
    }
  });
}
