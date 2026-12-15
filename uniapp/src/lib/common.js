export function toast(title) {
  uni.showToast({ title, icon: "none" });
}
export function guardAuth() {
  if (!uni.getStorageSync("chi-le-me-session")) {
    uni.reLaunch({ url: "/pages/login/index" });
    return false;
  }
  return true;
}
export function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
}
export function ratingLabel(value) {
  return { good: "好吃", ok: "一般", bad: "踩雷" }[value] || "一般";
}
