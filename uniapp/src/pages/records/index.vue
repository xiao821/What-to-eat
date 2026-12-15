<template>
  <view class="page-shell">
    <view class="topbar">
      <view><text class="eyebrow">今天也好好吃饭</text><text class="page-title">吃了没</text></view>
      <view class="top-actions">
        <text class="icon-button" @click="openCategories">分类</text>
        <text class="icon-button" @click="openWheel">转盘</text>
      </view>
    </view>
    <view class="summary-row">
      <view class="summary-card"><text class="summary-number">{{ records.length }}</text><text class="summary-label">条记录</text></view>
      <view class="summary-card"><text class="summary-number">{{ goodCount }}</text><text class="summary-label">次好吃</text></view>
    </view>
    <view class="section-heading"><text>最近吃过</text><text class="muted" @click="loadRecords">刷新</text></view>
    <view v-if="loading" class="state-card"><text class="spinner">●</text><text>正在读取记录…</text></view>
    <view v-else-if="error" class="state-card error-state"><text>{{ error }}</text><button class="retry-button" @click="loadRecords">重试</button></view>
    <view v-else-if="!records.length" class="empty-card"><text class="empty-emoji">🍚</text><text class="empty-title">还没有记录</text><text class="muted">记下第一顿，之后更容易想起喜欢的味道。</text><button class="primary-button small" @click="addRecord">记一笔</button></view>
    <view v-else class="record-list">
      <view v-for="record in records" :key="record.id" class="record-card">
        <view class="record-head">
          <view class="dish-icon">{{ categoryEmoji(record.category_name) }}</view>
          <view class="record-main">
            <view class="dish-line"><text class="dish-name">{{ record.dish_name }}</text><text :class="['rating', record.rating]">{{ ratingLabel(record.rating) }}</text></view>
            <text class="record-meta">{{ record.shop_name || '店铺未填写' }}<text v-if="record.category_name"> · {{ record.category_name }}</text></text>
          </view>
          <text class="more" @click="recordMenu(record)">•••</text>
        </view>
        <view class="record-foot">
          <text>{{ formatDate(record.eaten_at) }}</text>
          <text v-if="record.price_cents != null" class="price">¥{{ (record.price_cents / 100).toFixed(2) }}</text>
        </view>
        <text v-if="record.notes" class="record-notes">{{ record.notes }}</text>
        <text v-if="record.images && record.images.length" class="photo-count">📷 {{ record.images.length }} 张照片已保存</text>
      </view>
    </view>
    <view class="bottom-actions">
      <button class="secondary-button" @click="logout">退出登录</button>
      <button class="primary-button" @click="addRecord">＋ 记一笔</button>
    </view>
  </view>
</template>

<script>
import { request, clearToken } from '../../lib/api'
import { guardAuth, formatDate, ratingLabel, toast } from '../../lib/common'
export default {
  data() { return { records: [], loading: true, error: '' } },
  computed: { goodCount() { return this.records.filter(item => item.rating === 'good').length } },
  onLoad() { if (guardAuth()) this.loadRecords() },
  onShow() { if (uni.getStorageSync('chi-le-me-session')) this.loadRecords() },
  onPullDownRefresh() { this.loadRecords().finally(() => uni.stopPullDownRefresh()) },
  methods: {
    formatDate, ratingLabel,
    async loadRecords() {
      if (!guardAuth()) return
      this.loading = true; this.error = ''
      try {
        const data = await request('/records?limit=200')
        this.records = Array.isArray(data) ? data : []
      } catch (error) { this.error = error.message || '读取记录失败。' }
      finally { this.loading = false }
    },
    categoryEmoji(name) {
      if (/火锅/.test(name || '')) return '🍲'
      if (/奶茶|饮品/.test(name || '')) return '🧋'
      if (/烤肉/.test(name || '')) return '🥩'
      if (/粉面/.test(name || '')) return '🍜'
      if (/早餐/.test(name || '')) return '🥪'
      return '🍽️'
    },
    addRecord() { uni.navigateTo({ url: '/pages/record-add/index' }) },
    openWheel() { uni.navigateTo({ url: '/pages/wheel/index' }) },
    openCategories() { uni.navigateTo({ url: '/pages/categories/index' }) },
    recordMenu(record) {
      uni.showActionSheet({ itemList: ['删除这条记录'], success: async ({ tapIndex }) => {
        if (tapIndex !== 0) return
        try { await request(`/records/${record.id}`, { method: 'DELETE' }); this.records = this.records.filter(item => item.id !== record.id); toast('已删除') }
        catch (error) { toast(error.message || '删除失败') }
      } })
    },
    logout() { clearToken(); uni.reLaunch({ url: '/pages/login/index' }) },
  },
}
</script>

<style scoped>
.page-shell { min-height: 100vh; padding: 62rpx 34rpx 190rpx; background: #fbf7f2; }
.topbar { display: flex; justify-content: space-between; align-items: center; }
.eyebrow { display: block; color: #9a8174; font-size: 23rpx; margin-bottom: 8rpx; }
.page-title { display: block; font-size: 50rpx; font-weight: 800; color: #38251d; }
.top-actions { display: flex; gap: 12rpx; }
.icon-button { padding: 16rpx 22rpx; border-radius: 30rpx; color: #8a4d34; background: #f2e5dc; font-size: 24rpx; }
.summary-row { display: flex; gap: 18rpx; margin-top: 34rpx; }
.summary-card { flex: 1; padding: 22rpx 26rpx; border-radius: 22rpx; background: #fff; border: 1rpx solid #f0e4dc; }
.summary-number { font-size: 40rpx; font-weight: 800; color: #a44f32; margin-right: 10rpx; }
.summary-label { color: #8c7a70; font-size: 23rpx; }
.section-heading { margin: 42rpx 2rpx 20rpx; display: flex; justify-content: space-between; font-size: 31rpx; font-weight: 700; }
.muted { color: #9a877c; font-size: 23rpx; font-weight: 400; }
.record-list { display: flex; flex-direction: column; gap: 18rpx; }
.record-card { padding: 26rpx; border-radius: 24rpx; background: #fff; box-shadow: 0 8rpx 24rpx #5433210a; }
.record-head { display: flex; align-items: center; gap: 18rpx; }
.dish-icon { width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; border-radius: 22rpx; background: #fff0e6; font-size: 38rpx; }
.record-main { flex: 1; min-width: 0; }
.dish-line { display: flex; align-items: center; gap: 12rpx; }
.dish-name { font-size: 30rpx; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rating { flex: none; padding: 6rpx 12rpx; font-size: 20rpx; border-radius: 18rpx; background: #e7f3e7; color: #467249; }
.rating.bad { color: #a74a40; background: #ffebe8; }.rating.ok { color: #8a6a32; background: #fff4da; }
.record-meta { display: block; margin-top: 8rpx; color: #8c7a70; font-size: 23rpx; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.more { padding: 8rpx; color: #9a877c; letter-spacing: 2rpx; }
.record-foot { margin: 24rpx 0 0 90rpx; display: flex; justify-content: space-between; color: #9a877c; font-size: 22rpx; }
.price { color: #a44f32; font-weight: 700; font-size: 25rpx; }
.record-notes { display: block; margin: 16rpx 0 0 90rpx; color: #55443b; line-height: 1.4; font-size: 24rpx; }
.photo-count { display: block; margin: 14rpx 0 0 90rpx; color: #977666; font-size: 22rpx; }
.state-card, .empty-card { margin-top: 22rpx; padding: 54rpx 30rpx; display: flex; flex-direction: column; align-items: center; gap: 20rpx; border-radius: 24rpx; background: white; text-align: center; color: #79685e; }
.error-state { color: #982f28; word-break: break-word; line-height: 1.45; }
.retry-button { margin-top: 8rpx; padding: 0 38rpx; height: 72rpx; line-height: 72rpx; border-radius: 36rpx; color: white; background: #a44f32; font-size: 24rpx; }
.empty-emoji { font-size: 74rpx; }.empty-title { font-size: 32rpx; color: #38251d; font-weight: 700; }
.bottom-actions { position: fixed; z-index: 2; left: 0; right: 0; bottom: 0; display: flex; gap: 18rpx; padding: 20rpx 30rpx calc(20rpx + env(safe-area-inset-bottom)); background: #fbf7f2ef; box-shadow: 0 -8rpx 28rpx #5433210a; }
.primary-button, .secondary-button { flex: 1; height: 92rpx; line-height: 92rpx; border: 0; border-radius: 48rpx; font-size: 28rpx; font-weight: 700; }
.primary-button { color: #fff; background: #a44f32; }.secondary-button { color: #8a5944; background: #f1e5dc; }
.small { flex: none; width: 260rpx; height: 78rpx; line-height: 78rpx; margin-top: 8rpx; }
</style>
