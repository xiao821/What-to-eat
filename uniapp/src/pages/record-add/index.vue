<template>
  <view class="page-shell">
    <view class="nav"><text class="back" @click="back">‹</text><text class="nav-title">记一笔</text><text class="nav-side"></text></view>
    <view class="intro"><text class="title">这顿吃了什么？</text><text class="subtitle">记下味道，下次更好选。</text></view>
    <view class="form-card">
      <view class="field"><text class="label">菜名 <text class="required">*</text></text><input v-model="form.dish_name" class="input" maxlength="120" placeholder="比如：酸汤面" /></view>
      <view class="field"><text class="label">店铺</text><input v-model="form.shop_name" class="input" maxlength="120" placeholder="店铺或外卖商家" /></view>
      <view class="field"><text class="label">分类</text><picker :range="categoryNames" @change="chooseCategory"><view class="picker-value">{{ selectedCategory ? selectedCategory.name : '选择一个分类' }}<text>⌄</text></view></picker></view>
      <view class="field"><text class="label">价格</text><view class="price-wrap"><text>¥</text><input v-model="price" class="price-input" type="digit" placeholder="0.00" /></view></view>
      <view class="field"><text class="label">评价</text><view class="rating-options"><view v-for="item in ratings" :key="item.value" :class="['rating-option', { active: form.rating === item.value }]" @click="form.rating = item.value">{{ item.emoji }} {{ item.label }}</view></view></view>
      <view class="field"><text class="label">用餐时间</text><picker mode="date" :value="date" @change="date = $event.detail.value"><view class="picker-value">{{ date }}<text>⌄</text></view></picker></view>
      <view class="field"><text class="label">位置（可选）</text><input v-model="form.location_text" class="input" maxlength="200" placeholder="商圈、街道或其他备注" /></view>
      <view class="field"><text class="label">备注</text><textarea v-model="form.notes" class="textarea" maxlength="2000" placeholder="口味、分量、下次还想不想吃…" /></view>
      <view class="field"><text class="label">照片（可选）</text><view class="photo-row"><view v-for="(path, index) in photos" :key="path" class="photo-preview"><image :src="path" mode="aspectFill" /><text @click="removePhoto(index)">×</text></view><view v-if="photos.length < 5" class="add-photo" @click="pickPhoto">＋<text>添加照片</text></view></view></view>
    </view>
    <view v-if="error" class="error-box">{{ error }}</view>
    <button class="save-button" :disabled="busy" @click="save">{{ busy ? '保存中…' : '保存记录' }}</button>
  </view>
</template>

<script>
import { request, uploadImage } from '../../lib/api'
import { guardAuth, toast } from '../../lib/common'
export default {
  data() {
    const now = new Date()
    return {
      categories: [],
      categoryNames: [],
      selectedCategory: null,
      date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
      price: '',
      photos: [],
      busy: false,
      error: '',
      ratings: [{ value: 'good', label: '好吃', emoji: '😋' }, { value: 'ok', label: '一般', emoji: '😐' }, { value: 'bad', label: '踩雷', emoji: '🥲' }],
      form: { dish_name: '', shop_name: '', category_id: null, rating: 'good', location_text: '', notes: '' },
    }
  },
  onLoad() { if (!guardAuth()) return; this.loadCategories() },
  methods: {
    back() { uni.navigateBack() },
    async loadCategories() {
      try { this.categories = await request('/categories'); this.categoryNames = this.categories.map(item => item.name) }
      catch (error) { this.error = `读取分类失败：${error.message}` }
    },
    chooseCategory(event) { this.selectedCategory = this.categories[Number(event.detail.value)] || null; this.form.category_id = this.selectedCategory ? this.selectedCategory.id : null },
    pickPhoto() {
      uni.chooseImage({ count: 5 - this.photos.length, sizeType: ['compressed'], sourceType: ['album', 'camera'], success: result => { this.photos = [...this.photos, ...result.tempFilePaths].slice(0, 5) }, fail: result => { if (!/cancel/i.test(result.errMsg || '')) toast('无法选择图片') } })
    },
    removePhoto(index) { this.photos.splice(index, 1) },
    async save() {
      if (this.busy) return
      if (!this.form.dish_name.trim()) { this.error = '请先填写菜名。'; return }
      const amount = this.price.trim() ? Number(this.price.trim()) : null
      if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 999999)) { this.error = '价格格式不正确。'; return }
      this.busy = true; this.error = ''
      try {
        const eatenAt = new Date(`${this.date}T12:00:00`).toISOString()
        const result = await request('/records', { method: 'POST', data: { ...this.form, dish_name: this.form.dish_name.trim(), shop_name: this.form.shop_name.trim(), price_cents: amount === null ? null : Math.round(amount * 100), eaten_at: eatenAt } })
        let imageError = ''
        for (const path of this.photos) {
          try { await uploadImage(result.id, path) } catch (error) { imageError = error.message; break }
        }
        if (imageError) toast(`记录已保存，照片未全部上传：${imageError}`)
        else toast('记录保存成功')
        setTimeout(() => uni.navigateBack(), 250)
      } catch (error) { this.error = error.message || '保存失败。' }
      finally { this.busy = false }
    },
  },
}
</script>

<style scoped>
.page-shell { min-height: 100vh; padding: 48rpx 32rpx 50rpx; background: #fbf7f2; }
.nav { height: 76rpx; display: flex; align-items: center; justify-content: space-between; }
.back { width: 64rpx; font-size: 60rpx; line-height: 60rpx; color: #7e5948; }.nav-title { font-size: 31rpx; font-weight: 700; }.nav-side { width: 64rpx; }
.intro { margin: 34rpx 4rpx 24rpx; }.title { display: block; font-size: 42rpx; font-weight: 800; }.subtitle { display: block; margin-top: 10rpx; font-size: 24rpx; color: #928076; }
.form-card { padding: 4rpx 26rpx; border-radius: 26rpx; background: #fff; }
.field { padding: 25rpx 0; border-bottom: 1rpx solid #f2ebe5; }.field:last-child { border-bottom: none; }
.label { display: block; margin-bottom: 15rpx; font-size: 25rpx; font-weight: 650; color: #5b463b; }.required { color: #b84033; }
.input { height: 76rpx; padding: 0 22rpx; border-radius: 16rpx; background: #fcfaf8; font-size: 27rpx; }
.picker-value { height: 76rpx; padding: 0 22rpx; display: flex; justify-content: space-between; align-items: center; border-radius: 16rpx; background: #fcfaf8; color: #76645a; font-size: 26rpx; }
.price-wrap { display: flex; align-items: center; height: 76rpx; padding: 0 22rpx; border-radius: 16rpx; background: #fcfaf8; color: #a44f32; font-size: 28rpx; }.price-input { height: 76rpx; flex: 1; padding-left: 10rpx; font-size: 27rpx; }
.rating-options { display: flex; gap: 14rpx; }.rating-option { flex: 1; padding: 18rpx 8rpx; border-radius: 18rpx; text-align: center; background: #f8f4f0; color: #77645a; font-size: 23rpx; }.rating-option.active { color: #964a31; background: #f9e8de; font-weight: 700; }
.textarea { width: 100%; min-height: 130rpx; padding: 18rpx 22rpx; border-radius: 16rpx; background: #fcfaf8; font-size: 26rpx; }
.photo-row { display: flex; gap: 14rpx; flex-wrap: wrap; }.photo-preview, .add-photo { width: 128rpx; height: 128rpx; position: relative; border-radius: 18rpx; overflow: hidden; background: #f8f2ed; }.photo-preview image { width: 100%; height: 100%; }.photo-preview text { position: absolute; right: 5rpx; top: 5rpx; width: 38rpx; height: 38rpx; border-radius: 50%; color: white; background: #0008; text-align: center; line-height: 36rpx; font-size: 30rpx; }.add-photo { display: flex; flex-direction: column; justify-content: center; align-items: center; color: #a07965; font-size: 42rpx; }.add-photo text { font-size: 19rpx; margin-top: 4rpx; }
.error-box { margin-top: 20rpx; padding: 18rpx; color: #8e2d27; background: #ffe9e5; border-radius: 16rpx; font-size: 24rpx; line-height: 1.4; word-break: break-word; }
.save-button { margin: 30rpx 0 0; height: 94rpx; line-height: 94rpx; color: white; background: #a44f32; border: 0; border-radius: 48rpx; font-size: 29rpx; font-weight: 700; }.save-button[disabled] { opacity: .6; }
</style>
