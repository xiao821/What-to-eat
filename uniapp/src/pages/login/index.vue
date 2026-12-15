<template>
  <view class="login-page">
    <view class="login-card">
      <view class="brand-mark">🍜</view>
      <text class="brand-title">吃了没</text>
      <text class="brand-subtitle">记住喜欢的味道，也帮你决定下一顿。</text>
      <view class="form">
        <view class="field">
          <text class="field-label">邮箱</text>
          <input v-model="email" class="input" type="text" autocomplete="email" placeholder="请输入邮箱" confirm-type="next" />
        </view>
        <view class="field">
          <text class="field-label">密码</text>
          <input v-model="password" class="input" password placeholder="请输入密码" confirm-type="go" @confirm="login" />
        </view>
        <view v-if="error" class="error-box">{{ error }}</view>
        <button class="primary-button" :disabled="busy" @click="login">
          <text v-if="busy">正在登录…</text><text v-else>登录</text>
        </button>
        <button class="link-button" :disabled="busy" @click="testConnection">测试服务器连接</button>
      </view>
      <view class="privacy-note"><text>🔒</text><text>仅自己可见 · 私密保存</text></view>
    </view>
  </view>
</template>

<script>
import { request, setToken, getToken } from '../../lib/api'
import { toast } from '../../lib/common'
export default {
  data() { return { email: '', password: '', busy: false, error: '' } },
  onLoad() {
    if (getToken()) uni.reLaunch({ url: '/pages/records/index' })
  },
  methods: {
    async login() {
      if (this.busy) return
      if (!this.email.trim() || !this.password) { this.error = '请填写邮箱和密码。'; return }
      this.busy = true; this.error = ''
      try {
        const result = await request('/auth/login', { method: 'POST', auth: false, data: { email: this.email.trim(), password: this.password } })
        if (!result || !result.token) throw new Error('服务器没有返回登录凭证。')
        setToken(result.token)
        uni.reLaunch({ url: '/pages/records/index' })
      } catch (error) { this.error = error.message || '登录失败，请稍后重试。' }
      finally { this.busy = false }
    },
    async testConnection() {
      this.busy = true; this.error = ''
      try { await request('/health', { auth: false }); toast('服务器连接正常') }
      catch (error) { this.error = error.message || '服务器连接失败。' }
      finally { this.busy = false }
    },
  },
}
</script>

<style scoped>
.login-page { min-height: 100vh; padding: 64rpx 42rpx; display: flex; align-items: center; justify-content: center; background: radial-gradient(circle at 15% 5%, #f6dfd2 0, transparent 36%), #fbf7f2; }
.login-card { width: 100%; max-width: 620rpx; display: flex; flex-direction: column; align-items: stretch; }
.brand-mark { width: 126rpx; height: 126rpx; margin: 0 auto 28rpx; border-radius: 38rpx; display: flex; align-items: center; justify-content: center; font-size: 66rpx; background: #ffe6d9; box-shadow: 0 14rpx 34rpx #91523d1c; }
.brand-title { text-align: center; font-size: 62rpx; font-weight: 800; letter-spacing: 5rpx; color: #38251d; }
.brand-subtitle { margin-top: 16rpx; text-align: center; font-size: 27rpx; color: #806d63; }
.form { margin-top: 66rpx; }
.field { margin-bottom: 28rpx; }
.field-label { display: block; margin: 0 0 12rpx 8rpx; font-size: 26rpx; color: #69554b; }
.input { height: 100rpx; padding: 0 28rpx; border-radius: 24rpx; background: #fff; border: 2rpx solid #eadbd1; font-size: 30rpx; }
.error-box { margin: 10rpx 0 22rpx; padding: 22rpx; border-radius: 18rpx; color: #8e2d27; background: #ffe9e5; line-height: 1.45; font-size: 25rpx; word-break: break-word; }
.primary-button { height: 100rpx; margin-top: 18rpx; line-height: 100rpx; border: 0; border-radius: 54rpx; color: white; background: #a44f32; font-size: 32rpx; font-weight: 700; }
.primary-button[disabled] { opacity: .6; }
.link-button { margin-top: 20rpx; border: 0; background: transparent; color: #8a5944; font-size: 25rpx; }
.privacy-note { margin-top: 40rpx; display: flex; justify-content: center; gap: 12rpx; color: #9a877c; font-size: 23rpx; }
</style>
