<template>
  <view class="screen login-screen">
    <view class="login-art">
      <view class="art-halo"></view><view class="halo-small"></view>
      <text class="spark spark-one">✦</text
      ><text class="spark spark-two">✧</text
      ><text class="spark spark-three">✦</text>
      <image class="bowl-mascot" src="/static/food/hero.svg" mode="aspectFit" />
      <text class="login-wordmark">吃了没</text
      ><text class="login-tagline">每一顿，都值得好好记住</text>
    </view>
    <view class="login-form">
      <view class="login-field"
        ><AppIcon name="mail" :size="19" /><input
          v-model="email"
          placeholder="邮箱地址"
          placeholder-style="color:#b4ada1"
          type="text"
          confirm-type="next"
          class="login-input"
      /></view>
      <view class="login-field"
        ><AppIcon name="lock" :size="19" /><input
          v-model="password"
          :password="!showPassword"
          placeholder="密码"
          placeholder-style="color:#b4ada1"
          confirm-type="go"
          class="login-input"
          @confirm="login" /><button
          class="icon-btn eye"
          :aria-label="showPassword ? '隐藏密码' : '显示密码'"
          @click="showPassword = !showPassword"
        >
          <AppIcon name="eye" :size="17" /></button
      ></view>
      <view v-if="error" class="error-box">{{ error }}</view>
      <button
        class="yellow-button login-submit"
        :disabled="busy"
        @click="login"
      >
        {{ busy ? "正在登录…" : "登录" }}
      </button>
      <view class="privacy"
        ><AppIcon name="lock" :size="12" /><text
          >你的饮食小记，仅自己可见</text
        ></view
      >
    </view>
    <view class="login-footer"
      ><view></view><text>好好吃饭 · 好好生活</text><view></view
    ></view>
  </view>
</template>
<script>
import AppIcon from "../../components/AppIcon.vue";
import { request, setToken, getToken } from "../../lib/api";
export default {
  components: { AppIcon },
  data() {
    return {
      email: "",
      password: "",
      showPassword: false,
      busy: false,
      error: "",
    };
  },
  onLoad() {
    if (getToken()) uni.reLaunch({ url: "/pages/records/index" });
  },
  methods: {
    async login() {
      if (this.busy) return;
      if (!this.email.trim() || !this.password) {
        this.error = "请填写邮箱和密码。";
        return;
      }
      this.busy = true;
      this.error = "";
      try {
        const data = await request("/auth/login", {
          method: "POST",
          auth: false,
          data: { email: this.email.trim(), password: this.password },
        });
        if (!data?.token) throw new Error("登录失败，请稍后再试。");
        setToken(data.token);
        uni.setStorageSync("chi-le-me-email", this.email.trim());
        uni.reLaunch({ url: "/pages/records/index" });
      } catch (e) {
        this.error = e.message;
      } finally {
        this.busy = false;
      }
    },
  },
};
</script>
<style scoped>
.login-screen {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background: linear-gradient(155deg, #fffbee 0%, #fcf6e9 60%, #fbf1e5 100%);
  padding: 0 34px calc(25px + env(safe-area-inset-bottom));
}
.login-art {
  position: relative;
  display: flex;
  align-items: center;
  flex-direction: column;
  justify-content: flex-end;
  height: 43vh;
  min-height: 280px;
  max-height: 390px;
  padding-bottom: 22px;
}
.art-halo {
  position: absolute;
  width: 310px;
  height: 220px;
  border-radius: 50%;
  background: radial-gradient(
    ellipse,
    #ffe9ad90,
    #fff1cb40 65%,
    transparent 72%
  );
  top: 35px;
  left: 50%;
  transform: translateX(-50%);
}
.halo-small {
  position: absolute;
  width: 230px;
  height: 22px;
  bottom: 77px;
  left: 50%;
  transform: translateX(-50%);
  border-radius: 50%;
  background: #fce3a343;
}
.bowl-mascot {
  position: relative;
  width: 245px;
  height: 193px;
  z-index: 1;
}
.login-wordmark {
  font-size: 27px;
  font-weight: 800;
  letter-spacing: 5px;
  margin-top: -2px;
  color: #382d22;
}
.login-tagline {
  margin-top: 8px;
  color: #ac946d;
  font-size: 11px;
  letter-spacing: 2px;
}
.spark {
  position: absolute;
  color: #eab95c;
  font-size: 19px;
}
.spark-one {
  top: 25%;
  left: 16%;
  transform: rotate(16deg);
}
.spark-two {
  right: 12%;
  top: 34%;
  font-size: 25px;
}
.spark-three {
  left: 28%;
  top: 17%;
  font-size: 11px;
}
.login-form {
  margin-top: 22px;
}
.login-field {
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid #e8dfd1;
  padding: 0 8px;
  height: 57px;
  margin-bottom: 10px;
}
.login-input {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  height: 50px;
}
.eye {
  width: 25px;
  opacity: 0.55;
}
.login-submit {
  margin-top: 33px;
  height: 46px;
  line-height: 46px;
  letter-spacing: 5px;
}
.privacy {
  display: flex;
  gap: 6px;
  justify-content: center;
  align-items: center;
  color: #b3a590;
  font-size: 10px;
  margin-top: 20px;
}
.privacy image {
  opacity: 0.4;
}
.login-footer {
  display: flex;
  gap: 11px;
  justify-content: center;
  align-items: center;
  margin-top: auto;
  padding-top: 65px;
  color: #baac96;
  font-size: 10px;
  letter-spacing: 1.5px;
}
.login-footer view {
  height: 1px;
  width: 24px;
  background: #ded3bf;
}
@media (max-height: 650px) {
  .login-art {
    min-height: 245px;
    height: 40vh;
  }
  .bowl-mascot {
    width: 205px;
    height: 164px;
  }
  .login-footer {
    padding-top: 35px;
  }
  .login-form {
    margin-top: 10px;
  }
}
</style>
