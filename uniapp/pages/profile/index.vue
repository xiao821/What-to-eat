<template>
  <view class="screen with-nav fixed-screen profile-screen">
    <view class="page-header">
      <button class="icon-btn" aria-label="返回记录" @click="home">
        <AppIcon name="back" />
      </button>
      <text class="header-title">我的</text>
      <view class="header-spacer"></view>
    </view>
    <scroll-view scroll-y class="page-scroll" :show-scrollbar="false">
      <view class="profile-hero">
        <view class="avatar"><image src="/static/food/rice.svg" /></view>
        <text class="profile-title">好好吃饭的人</text>
        <text class="profile-email">{{ email || "我的私密饮食小记" }}</text>
      </view>
      <view class="profile-card">
        <view class="profile-row" @click="go('categories')">
          <AppIcon name="grid" :size="20" />
          <text>分类管理</text>
          <AppIcon name="chevron" :size="15" />
        </view>
        <view class="profile-row" @click="go('wheel')">
          <AppIcon name="wheel" :size="20" />
          <text>我的转盘</text>
          <AppIcon name="chevron" :size="15" />
        </view>
        <view class="profile-row">
          <AppIcon name="lock" :size="19" />
          <text>记录默认私密</text>
          <text class="row-hint">仅自己可见</text>
        </view>
        <view class="profile-row" @click="exportTimings">
          <AppIcon name="settings" :size="19" />
          <text>导出接口诊断记录</text>
          <text class="row-hint">复制文本</text>
          <AppIcon name="chevron" :size="15" />
        </view>
      </view>
      <view class="about-card">
        <text class="about-title">吃了没</text>
        <text>好好吃饭，是认真生活的小事。</text>
        <text class="version">版本 0.3.7 · 奶油黄的一天</text>
      </view>
    </scroll-view>
    <view class="profile-actions">
      <button class="outline-button logout" @click="logout">退出登录</button>
    </view>
    <BottomNav active="profile" />
  </view>
</template>
<script>
import AppIcon from "../../components/AppIcon.vue";
import BottomNav from "../../components/BottomNav.vue";
import { request, clearToken, exportApiTimings } from "../../lib/api";
import { guardAuth } from "../../lib/common";
export default {
  components: { AppIcon, BottomNav },
  data() {
    return { email: "" };
  },
  onLoad() {
    if (guardAuth()) this.email = uni.getStorageSync("chi-le-me-email") || "";
  },
  methods: {
    home() {
      uni.reLaunch({ url: "/pages/records/index" });
    },
    go(page) {
      uni.reLaunch({ url: `/pages/${page}/index` });
    },
    exportTimings() {
      uni.setClipboardData({
        data: exportApiTimings(),
        success: () => uni.showToast({ title: "诊断记录已复制", icon: "success" }),
        fail: () => uni.showToast({ title: "复制失败，请重试", icon: "none" }),
      });
    },
    logout() {
      uni.showModal({
        title: "退出登录",
        content: "记录会保留在云端，下次登录就能继续查看。",
        success: async (result) => {
          if (!result.confirm) return;
          try {
            await request("/auth/logout", { method: "POST" });
          } catch {}
          clearToken();
          uni.reLaunch({ url: "/pages/login/index" });
        },
      });
    },
  },
};
</script>
<style scoped>
.profile-screen {
  background: linear-gradient(#fffbe9, #fffdf6 60%);
}
.profile-hero {
  display: flex;
  align-items: center;
  flex-direction: column;
  padding: 20px 0 35px;
}
.avatar {
  width: 84px;
  height: 84px;
  border-radius: 50%;
  background: #fbe6b1;
  border: 5px solid #fff5d9;
  display: flex;
  align-items: center;
  justify-content: center;
}
.avatar image {
  width: 67px;
  height: 67px;
}
.profile-title {
  font-size: 20px;
  font-weight: 650;
  margin-top: 16px;
}
.profile-email {
  font-size: 11px;
  color: #a99b83;
  margin-top: 8px;
}
.profile-card {
  background: #fffdfa;
  border: 1px solid #efe8da;
  border-radius: 19px;
  padding: 0 17px;
}
.profile-row {
  height: 59px;
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid #f0eade;
  font-size: 13px;
  cursor: pointer;
}
.profile-row:last-child {
  border: 0;
}
.profile-row > text:first-of-type {
  flex: 1;
}
.row-hint {
  font-size: 11px;
  color: #afa28d;
}
.about-card {
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 10px;
  padding: 35px 0;
  color: #a99b83;
  font-size: 11px;
}
.about-title {
  font-size: 19px;
  font-weight: 650;
  letter-spacing: 3px;
  color: #9c8356;
}
.version {
  font-size: 9px;
  letter-spacing: 1px;
}
.logout {
  max-width: 280px;
  margin: auto;
  color: #b47a64;
}
.profile-actions {
  flex-shrink: 0;
  padding: 14px 0 18px;
}
.profile-actions .logout {
  display: block;
}
</style>
