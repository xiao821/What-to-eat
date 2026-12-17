<template>
  <view class="sheet-shade" @click.self="$emit('close')">
    <view class="sheet detail-sheet">
      <view class="detail-header">
        <view>
          <text class="detail-eyebrow">这一餐的小记</text>
          <text class="detail-title">{{ mealTitle }}</text>
        </view>
        <button class="icon-btn" aria-label="关闭详情" @click="$emit('close')">
          <AppIcon name="close" />
        </button>
      </view>
      <scroll-view scroll-y class="detail-scroll" :show-scrollbar="false">
        <view class="detail-body">
          <view class="detail-overview">
            <view>
              <text class="detail-shop">
                {{ record.shop_name || "店铺未填写" }}
              </text>
              <text class="detail-date">{{ formatDate(record.eaten_at) }}</text>
            </view>
            <view class="detail-price">
              <text>
                {{
                  record.price_cents == null
                    ? "未记价格"
                    : "¥" + (record.price_cents / 100).toFixed(2)
                }}
              </text>
              <text class="price-caption">本次总花费</text>
            </view>
          </view>
          <view v-if="mealDishes.length > 1 || mealDishes[0]?.stall_name" class="detail-dishes">
            <text class="section-label">这顿吃了什么 · {{ mealDishes.length }} 道</text>
            <view v-for="(dish, index) in mealDishes" :key="dish.id || index" class="detail-dish-row">
              <view>
                <text class="detail-dish-name">{{ dish.dish_name }}</text>
                <text v-if="dish.stall_name" class="detail-dish-stall">{{ dish.stall_name }}</text>
              </view>
              <text :class="['dish-rating', dish.rating]">{{ ratingLabel(dish.rating) }}</text>
            </view>
          </view>
          <view class="detail-tags">
            <text v-if="mealDishes.length === 1" :class="['rating-tag', mealDishes[0].rating]">{{ ratingLabel(mealDishes[0].rating) }}</text>
            <text v-for="dish in mealDishes.filter((item) => item.category_name)" :key="dish.id || dish.dish_name" class="category-tag">{{ dish.category_name }}</text>
          </view>
          <view v-if="record.location_text" class="detail-section">
            <view class="section-label">
              <AppIcon name="pin" :size="15" />
              <text>用餐位置</text>
            </view>
            <text class="section-value">{{ record.location_text }}</text>
          </view>
          <view v-if="record.notes" class="detail-section">
            <text class="section-label">口味与心情</text>
            <text class="section-value notes">{{ record.notes }}</text>
          </view>
          <view v-if="record.images?.length" class="detail-section">
            <view class="section-label">
              <AppIcon name="camera" :size="15" />
              <text>好味道的瞬间 · {{ record.images.length }} 张</text>
            </view>
            <view v-if="loadingPhotos" class="photo-loading">照片加载中…</view>
            <view :class="['detail-gallery', { single: images.length === 1 }]">
              <image
                v-for="(src, index) in images"
                :key="src"
                :src="src"
                mode="aspectFill"
                @click="$emit('preview', index)"
              />
            </view>
            <text v-if="photoError" class="photo-error" @click="$emit('retry')">
              {{ photoError }} · 点击重试
            </text>
          </view>
        </view>
      </scroll-view>
      <view class="detail-footer">
        <button class="outline-button" @click="$emit('close')">关闭</button>
        <button class="yellow-button" @click="$emit('edit', record)">
          编辑记录
        </button>
      </view>
    </view>
  </view>
</template>
<script>
import AppIcon from "./AppIcon.vue";
import { formatDate, ratingLabel } from "../lib/common";
export default {
  components: { AppIcon },
  props: {
    record: Object,
    images: Array,
    loadingPhotos: Boolean,
    photoError: String,
  },
  emits: ["close", "preview", "edit", "retry"],
  computed: {
    mealDishes() {
      return this.record?.dishes?.length ? this.record.dishes : [{ dish_name: this.record?.dish_name, rating: this.record?.rating, category_name: this.record?.category_name }];
    },
    mealTitle() {
      return this.mealDishes.length === 1 ? this.mealDishes[0].dish_name : `${this.mealDishes[0].dish_name} 等 ${this.mealDishes.length} 道菜`;
    },
  },
  methods: { formatDate, ratingLabel },
};
</script>
<style scoped>
.detail-sheet {
  padding: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  height: 75vh;
  max-height: 780px;
  border-radius: 26px 26px 0 0;
}
.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 24px 24px 20px;
  border-bottom: 1px solid #eee7d8;
  flex-shrink: 0;
  gap: 15px;
}
.detail-header > view {
  min-width: 0;
  flex: 1;
}
.detail-eyebrow {
  display: block;
  font-size: 10px;
  letter-spacing: 1.5px;
  color: #b09d78;
  margin-bottom: 8px;
}
.detail-title {
  display: block;
  font-size: 23px;
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.detail-scroll {
  height: 0;
  min-height: 0;
  flex: 1;
}
.detail-body {
  padding: 20px 24px 25px;
}
.detail-overview {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.detail-overview > view:first-child {
  min-width: 0;
  flex: 1;
}
.detail-shop {
  font-size: 14px;
  line-height: 1.5;
  display: block;
  word-break: break-all;
}
.detail-date {
  display: block;
  font-size: 11px;
  color: #ad9e86;
  margin-top: 7px;
}
.detail-price {
  text-align: right;
  flex-shrink: 0;
  font-size: 19px;
  font-weight: 650;
  color: #806633;
}
.price-caption {
  display: block;
  font-size: 10px;
  font-weight: 400;
  color: #b4a589;
  margin-top: 6px;
}
.detail-tags {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 18px;
}
.detail-dishes {
  padding: 16px;
  margin-top: 18px;
  border-radius: 15px;
  background: #faf6ec;
}
.detail-dish-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 0 0;
}
.detail-dish-name,
.detail-dish-stall {
  display: block;
}
.detail-dish-name {
  color: #51483a;
  font-size: 13px;
  font-weight: 600;
}
.detail-dish-stall {
  margin-top: 3px;
  color: #a79a82;
  font-size: 10px;
}
.dish-rating {
  flex-shrink: 0;
  color: #90763c;
  font-size: 10px;
}
.dish-rating.bad {
  color: #b46754;
}
.category-tag {
  color: #948165;
}
.detail-tags > text {
  padding: 5px 11px;
  border-radius: 12px;
  background: #f5f0e5;
  font-size: 11px;
  color: #948165;
}
.detail-tags .rating-tag {
  color: #8d722e;
  background: #fbefc5;
}
.detail-tags .bad {
  color: #b46754;
  background: #fce7dd;
}
.detail-section {
  padding-top: 22px;
  margin-top: 20px;
  border-top: 1px solid #f0ebdf;
}
.section-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #ad9b7c;
}
.section-label image {
  opacity: 0.5;
}
.section-value {
  display: block;
  font-size: 13px;
  color: #655a46;
  line-height: 1.8;
  margin-top: 9px;
  word-break: break-word;
}
.notes {
  white-space: pre-wrap;
}
.detail-gallery {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
  margin-top: 12px;
}
.detail-gallery image {
  width: 100%;
  height: 125px;
  border-radius: 12px;
  cursor: zoom-in;
}
.detail-gallery.single {
  grid-template-columns: 1fr;
}
.detail-gallery.single image {
  height: 200px;
}
.photo-loading,
.photo-error {
  display: block;
  padding-top: 12px;
  font-size: 12px;
  color: #b29b72;
}
.photo-error {
  color: #b26755;
  cursor: pointer;
}
.detail-footer {
  display: flex;
  gap: 12px;
  border-top: 1px solid #eee7d8;
  padding: 15px 24px calc(18px + env(safe-area-inset-bottom));
  background: #fffdf6;
  flex-shrink: 0;
}
.detail-footer button {
  flex: 1;
}
</style>
