export const API_BASE = "https://eat.211508.xyz";
const TOKEN_KEY = "chi-le-me-session";

export function getToken() {
  try {
    return uni.getStorageSync(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}
export function setToken(token) {
  uni.setStorageSync(TOKEN_KEY, token);
}
export function clearToken() {
  uni.removeStorageSync(TOKEN_KEY);
}

export function request(
  path,
  { method = "GET", data, auth = true, timeout = 20000 } = {},
) {
  return new Promise((resolve, reject) => {
    const header = { "content-type": "application/json" };
    if (auth && getToken()) header.authorization = `Bearer ${getToken()}`;
    uni.request({
      url: `${API_BASE}${path}`,
      method,
      data,
      header,
      timeout,
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data);
          return;
        }
        const body = response.data || {};
        if (response.statusCode === 401) {
          clearToken();
          reject(
            new Error(auth ? "登录已失效，请重新登录。" : "邮箱或密码不正确。"),
          );
          return;
        }
        const message = body.error || `请求失败（HTTP ${response.statusCode}）`;
        reject(new Error(message));
      },
      fail(error) {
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
  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url: `${API_BASE}/records/${recordId}/images`,
      filePath,
      name: "file",
      header: { authorization: `Bearer ${getToken()}` },
      timeout: 30000,
      success(response) {
        let body = {};
        try {
          body = JSON.parse(response.data || "{}");
        } catch {}
        if (response.statusCode >= 200 && response.statusCode < 300)
          resolve(body);
        else
          reject(
            new Error(
              body.error || `图片上传失败（HTTP ${response.statusCode}）`,
            ),
          );
      },
      fail(error) {
        reject(new Error(`图片上传失败：${error.errMsg || "网络异常"}`));
      },
    });
  });
}

function imageUrl(id) {
  return `${API_BASE}/images/${id}`;
}

// Keep private pictures behind the same session checks as records. Never put
// session tokens in image URLs or make the R2 bucket public for thumbnails.
export function privateImage(id) {
  return new Promise((resolve, reject) => {
    uni.request({
      url: imageUrl(id),
      method: "GET",
      responseType: "arraybuffer",
      header: { authorization: `Bearer ${getToken()}` },
      timeout: 20000,
      success(response) {
        if (response.statusCode !== 200) {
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
      fail: () => reject(new Error("照片加载失败，请稍后重试")),
    });
  });
}

// Native uni.previewImage expects a local file path or an ordinary image URL;
// the authenticated thumbnail data URL is not a portable App preview source.
// Download each private image with the session header and pass its temporary
// file path to the platform previewer.
export function privateImageFile(id) {
  return new Promise((resolve, reject) => {
    uni.downloadFile({
      url: imageUrl(id),
      header: { authorization: `Bearer ${getToken()}` },
      timeout: 30000,
      success(response) {
        if (response.statusCode === 200 && response.tempFilePath) {
          resolve(response.tempFilePath);
        } else {
          reject(new Error("照片暂时无法读取"));
        }
      },
      fail: (error) =>
        reject(new Error(`照片加载失败：${error.errMsg || "网络异常"}`)),
    });
  });
}
