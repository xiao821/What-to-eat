<template>
  <view class="page-shell">
    <view class="nav"><text class="back" @click="back">‹</text><text class="nav-title">今天吃什么</text><text class="nav-side"></text></view>
    <view class="wheel-card">
      <text class="eyebrow">选择困难终结器</text>
      <text class="big-result">{{ chosen || '转一个试试' }}</text>
      <text class="subtext">{{ chosen ? '今天就吃这个！' : '把想吃的放进转盘里，交给好运气。' }}</text>
      <button class="spin-button" :disabled="busy" @click="spin">{{ busy ? '转动中…' : '🎲  开始抽签' }}</button>
    </view>
    <view class="section-head"><text>转盘内容</text><text class="add-link" @click="addItem">＋ 添加</text></view>
    <view v-if="error" class="error-box">{{ error }}</view>
    <view v-if="!items.length" class="empty">还没有选项，添加几个喜欢的菜吧。</view>
    <view v-for="item in items" :key="item.id" class="item-row"><text class="item-emoji">🍽️</text><text class="item-name">{{ item.name }}</text><text class="item-weight">权重 {{ item.weight || 1 }}</text><text class="remove" @click="removeItem(item)">×</text></view>
  </view>
</template>
<script>
import { request } from '../../lib/api'
import { guardAuth, toast } from '../../lib/common'
export default {
  data() { return { wheels: [], wheel: null, items: [], chosen: '', busy: false, error: '' } },
  onLoad() { if (guardAuth()) this.load() },
  methods: {
    back() { uni.navigateBack() },
    async load() {
      this.error = ''
      try {
        this.wheels = await request('/wheels')
        this.wheel = this.wheels[0] || await request('/wheels', { method: 'POST', data: { name: '想吃什么' } })
        this.items = this.wheel.items || []
      } catch (error) { this.error = error.message || '读取转盘失败。' }
    },
    spin() {
      if (!this.items.length) { toast('先添加几个选项'); return }
      const all = this.items.flatMap(item => Array(Math.max(1, Math.min(20, Number(item.weight) || 1))).fill(item.name))
      this.busy = true; this.chosen = ''
      setTimeout(() => { this.chosen = all[Math.floor(Math.random() * all.length)]; this.busy = false }, 850)
    },
    addItem() {
      uni.showModal({ title: '添加想吃的', editable: true, placeholderText: '例如：火锅、酸汤面', success: async result => {
        const name = (result.content || '').trim()
        if (!result.confirm || !name) return
        try { const item = await request(`/wheels/${this.wheel.id}/items`, { method: 'POST', data: { name, weight: 1 } }); this.items.push(item) }
        catch (error) { this.error = error.message || '添加失败。' }
      } })
    },
    removeItem(item) {
      uni.showModal({ title: '删除转盘选项', content: `确定删除“${item.name}”吗？`, success: async result => {
        if (!result.confirm) return
        try { await request(`/wheel-items/${item.id}`, { method: 'DELETE' }); this.items = this.items.filter(row => row.id !== item.id) }
        catch (error) { this.error = error.message || '删除失败。' }
      } })
    },
  },
}
</script>
<style scoped>
.page-shell { min-height: 100vh; padding: 48rpx 32rpx; background: #fbf7f2; }.nav { height: 76rpx; display:flex; align-items:center; justify-content:space-between; }.back { width:64rpx;font-size:60rpx;color:#7e5948; }.nav-title { font-size:31rpx;font-weight:700; }.nav-side{width:64rpx}
.wheel-card { margin-top: 42rpx; padding: 48rpx 30rpx; border-radius: 32rpx; text-align:center; background: linear-gradient(145deg,#fff7ed,#f6e4d8); }.eyebrow{display:block;color:#966650;font-size:23rpx}.big-result{display:block;min-height:100rpx;margin-top:26rpx;font-size:48rpx;font-weight:800;color:#422b20}.subtext{display:block;color:#927e72;font-size:23rpx}.spin-button{height:90rpx;line-height:90rpx;margin-top:34rpx;border:0;border-radius:48rpx;background:#a44f32;color:#fff;font-weight:700;font-size:28rpx}.section-head{display:flex;justify-content:space-between;align-items:center;margin:42rpx 4rpx 18rpx;font-size:30rpx;font-weight:700}.add-link{font-size:24rpx;color:#a44f32}.item-row{display:flex;align-items:center;gap:18rpx;margin-bottom:14rpx;padding:22rpx;border-radius:20rpx;background:white}.item-emoji{font-size:30rpx}.item-name{flex:1;font-size:27rpx;font-weight:600}.item-weight{color:#99877d;font-size:21rpx}.remove{padding:0 10rpx;color:#b34d40;font-size:38rpx}.empty{padding:45rpx 25rpx;text-align:center;color:#98877c;background:white;border-radius:22rpx;font-size:24rpx}.error-box{margin:18rpx 0;padding:18rpx;color:#8e2d27;background:#ffe9e5;border-radius:16rpx;font-size:23rpx;word-break:break-word}
</style>
