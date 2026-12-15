<template>
  <view class="page-shell">
    <view class="nav"><text class="back" @click="back">‹</text><text class="nav-title">饮食分类</text><text class="nav-side"></text></view>
    <text class="helper">自定义分类，整理你的饮食记录。</text>
    <view class="add-row"><input v-model="name" class="input" placeholder="新增分类名称" maxlength="40" @confirm="add" /><button class="add-button" @click="add">添加</button></view>
    <view v-if="error" class="error-box">{{ error }}</view>
    <view v-for="item in categories" :key="item.id" class="category-row"><text class="cat-icon">{{ emoji(item.name) }}</text><text class="cat-name">{{ item.name }}</text><text class="remove" @click="remove(item)">×</text></view>
  </view>
</template>
<script>
import { request } from '../../lib/api'
import { guardAuth, toast } from '../../lib/common'
export default {
  data() { return { categories: [], name: '', error: '' } },
  onLoad() { if (guardAuth()) this.load() },
  methods: {
    back() { uni.navigateBack() },
    async load() { try { this.categories = await request('/categories') } catch (error) { this.error = error.message || '读取分类失败。' } },
    emoji(name) { if (/火锅/.test(name)) return '🍲'; if (/奶茶|饮品/.test(name)) return '🧋'; if (/烤肉/.test(name)) return '🥩'; if (/粉面/.test(name)) return '🍜'; if (/早餐/.test(name)) return '🥪'; return '🍽️' },
    async add() {
      const name = this.name.trim(); if (!name) return
      try { const category = await request('/categories', { method: 'POST', data: { name } }); this.categories.push(category); this.name = ''; toast('分类已添加') }
      catch (error) { this.error = error.message || '添加失败。' }
    },
    remove(item) {
      uni.showModal({ title: '删除分类', content: `删除“${item.name}”？原有记录会保留，但不再归入该分类。`, success: async result => {
        if (!result.confirm) return
        try { await request(`/categories/${item.id}`, { method: 'DELETE' }); this.categories = this.categories.filter(category => category.id !== item.id) }
        catch (error) { this.error = error.message || '删除失败。' }
      } })
    },
  },
}
</script>
<style scoped>
.page-shell{min-height:100vh;padding:48rpx 32rpx;background:#fbf7f2}.nav{height:76rpx;display:flex;align-items:center;justify-content:space-between}.back{width:64rpx;font-size:60rpx;color:#7e5948}.nav-title{font-size:31rpx;font-weight:700}.nav-side{width:64rpx}.helper{display:block;margin:32rpx 4rpx;color:#928076;font-size:24rpx}.add-row{display:flex;gap:14rpx;margin-bottom:24rpx}.input{flex:1;height:82rpx;padding:0 22rpx;background:white;border-radius:18rpx;font-size:26rpx}.add-button{width:150rpx;height:82rpx;line-height:82rpx;border:0;border-radius:18rpx;color:white;background:#a44f32;font-size:25rpx}.category-row{display:flex;align-items:center;gap:18rpx;margin-bottom:12rpx;padding:21rpx 24rpx;border-radius:20rpx;background:white}.cat-icon{font-size:31rpx}.cat-name{flex:1;font-size:26rpx}.remove{padding:0 8rpx;color:#b34d40;font-size:36rpx}.error-box{margin:18rpx 0;padding:18rpx;color:#8e2d27;background:#ffe9e5;border-radius:16rpx;font-size:23rpx}
</style>
