<template>
  <view class="screen with-nav fixed-screen records-screen">
    <view class="page-header">
      <text class="little-brand">
        饭
        <text>食光小记</text>
      </text>
      <text class="header-title">吃了没</text>
      <button class="icon-btn" aria-label="设置" @click="profile">
        <AppIcon name="settings" :size="21" />
      </button>
    </view>
    <view class="search-box">
      <AppIcon name="search" :size="17" />
      <input
        v-model="search"
        placeholder="搜索记录…"
        placeholder-style="color:#b5ada0"
        class="search-input"
      />
      <button
        v-if="search"
        class="icon-btn clear-search"
        aria-label="清空搜索"
        @click="search = ''"
      >
        <AppIcon name="close" :size="14" />
      </button>
    </view>
    <scroll-view scroll-x class="filter-scroll" :show-scrollbar="false">
      <view class="filter-row">
        <view
          :class="['filter-pill', { active: !filter }]"
          @click="filter = ''"
        >
          全部
        </view>
        <view
          v-for="cat in categories"
          :key="cat.id"
          :class="['filter-pill', { active: filter === cat.id }]"
          @click="filter = cat.id"
        >
          {{ cat.name }}
        </view>
      </view>
    </scroll-view>
    <view class="list-caption">
      <text>{{ search ? "搜索结果" : "每一顿，都有好味道" }}</text>
      <text>{{ visibleRecords.length }} 次用餐</text>
    </view>
    <scroll-view
      scroll-y
      class="page-scroll"
      :show-scrollbar="false"
      refresher-enabled
      :refresher-triggered="refreshing"
      @refresherrefresh="refresh"
    >
      <view v-if="loading && !records.length" class="empty-state">正在翻开你的饮食小记…</view>
      <view v-else-if="error && !records.length" class="error-box" @click="loadRecords">
        {{ error }} · 点击重试
      </view>
      <view v-else-if="!visibleRecords.length" class="empty-state">
        <image src="/static/food/rice.svg" />
        <text>
          {{
            records.length
              ? "没有找到对应记录，换个关键词试试。"
              : "还没记下今天的味道，来记第一笔吧。"
          }}
        </text>
        <button
          v-if="!records.length"
          class="yellow-button empty-add"
          @click="addRecord"
        >
          记一笔
        </button>
      </view>
      <view v-else class="record-list">
        <view v-if="error" class="error-box" @click="refresh">
          更新失败，正在显示上次记录 · 点击重试
        </view>
        <view
          v-for="record in visibleRecords"
          :key="record.id"
          class="record-row"
          @click="openRecord(record)"
        >
          <view
            class="record-cover"
            @click.stop="previewRecord(record)"
            :style="{
              background: foodVisual(
                record.category_name || record.dish_name,
                record.category_icon_key,
              ).color,
            }"
          >
            <image
              v-if="thumbnails[record.id]"
              :src="thumbnails[record.id]"
              mode="aspectFill"
              class="food-photo"
            />
            <image
              v-else
              :src="
                foodSrc(
                  record.category_name || record.dish_name,
                  record.category_icon_key,
                )
              "
              mode="aspectFit"
              class="food-placeholder"
            />
            <view v-if="record.images?.length" class="photo-dot">
              <AppIcon name="camera" :size="11" />
              <text>{{ record.images.length }}</text>
            </view>
          </view>
          <view class="record-content">
            <view class="record-title-row">
              <text class="record-name">{{ mealTitle(record) }}</text>
              <button
                class="icon-btn row-more"
                aria-label="记录操作"
                @click.stop="recordMenu(record)"
              >
                <AppIcon name="more" :size="18" />
              </button>
            </view>
            <text class="record-shop">
              {{ record.shop_name || "好好吃饭的一天" }}
            </text>
            <view v-if="!record.dishes || record.dishes.length <= 1" class="rating-row">
              <view :class="['rating-face', record.rating]">
                {{
                  record.rating === "good"
                    ? "◡"
                    : record.rating === "bad"
                      ? "⌢"
                      : "−"
                }}
              </view>
              <text :class="['rating-label', record.rating]">
                {{ ratingLabel(record.rating) }}
              </text>
            </view>
            <text v-else class="meal-dish-summary">{{ record.dishes.map((dish) => dish.dish_name).join('、') }}</text>
            <view class="record-location">
              <AppIcon name="pin" :size="10" />
              <text>
                {{
                  record.location_text || record.category_name || "位置未填写"
                }}
              </text>
            </view>
            <view class="record-meta">
              <text>{{ formatDate(record.eaten_at) }}</text>
              <text class="record-price">
                {{
                  record.price_cents != null
                    ? "¥" +
                      (record.price_cents / 100).toFixed(2).replace(/\.00$/, "")
                    : "未记价格"
                }}
              </text>
            </view>
          </view>
        </view>
      </view>
      <view v-if="records.length && !loading" class="list-end">
        <view></view>
        <text>好好吃饭，慢慢记录</text>
        <view></view>
      </view>
    </scroll-view>
    <BottomNav active="records" />
    <RecordDetail
      v-if="selected"
      :record="selected"
      :images="detailImages"
      :loading-photos="loadingPhotos"
      :photo-error="photoError"
      @close="selected = null"
      @preview="preview"
      @edit="editRecord"
      @retry="openRecord(selected)"
    />
  </view>
</template>
<script>
import AppIcon from "../../components/AppIcon.vue";
import BottomNav from "../../components/BottomNav.vue";
import RecordDetail from "../../components/RecordDetail.vue";
import { request, cachedResponse, privateImage, privateImageFile } from "../../lib/api";
import { guardAuth, formatDate, ratingLabel, toast } from "../../lib/common";
import { foodVisual, foodSrc } from "../../lib/visuals";
import { forEachConcurrent } from "../../lib/concurrency";
export default {
  components: { AppIcon, BottomNav, RecordDetail },
  data() {
    return {
      records: [],
      categories: [],
      loading: true,
      error: "",
      search: "",
      filter: "",
      thumbnails: {},
      selected: null,
      detailImages: [],
      loadingPhotos: false,
      photoError: "",
      refreshing: false,
      pageVisible: false,
      thumbnailGeneration: 0,
    };
  },
  computed: {
    visibleRecords() {
      const q = this.search.trim().toLowerCase();
      return this.records.filter(
        (r) =>
          (!this.filter || r.category_id === this.filter || r.dishes?.some((dish) => dish.category_id === this.filter)) &&
          (!q ||
            [r.dish_name, r.shop_name, r.notes, r.location_text, ...(r.dishes || []).flatMap((dish) => [dish.dish_name, dish.stall_name])].some((v) =>
              (v || "").toLowerCase().includes(q),
            )),
      );
    },
  },
  onShow() {
    this.pageVisible = true;
    if (guardAuth()) {
      const saved = uni.getStorageSync("chi-le-me-filter");
      if (saved) {
        this.filter = saved;
        uni.removeStorageSync("chi-le-me-filter");
      }
      this.loadRecords();
    }
  },
  onHide() {
    this.pageVisible = false;
    this.thumbnailGeneration++;
  },
  onUnload() {
    this.pageVisible = false;
    this.thumbnailGeneration++;
  },
  methods: {
    formatDate,
    ratingLabel,
    foodVisual,
    foodSrc,
    mealTitle(record) {
      const dishes = record.dishes?.length ? record.dishes : [{ dish_name: record.dish_name }];
      return dishes.length === 1 ? dishes[0].dish_name : `${dishes[0].dish_name} 等 ${dishes.length} 道菜`;
    },
    async refresh() {
      this.refreshing = true;
      try {
        await this.loadRecords(true);
      } finally {
        this.refreshing = false;
      }
    },
    applyRecords(rows) {
      const next = Array.isArray(rows) ? rows : [];
      const thumbnails = {};
      for (const row of next) {
        const old = this.records.find((r) => r.id === row.id);
        if (row.images?.[0]?.id && row.images[0].id === old?.images?.[0]?.id && this.thumbnails[row.id])
          thumbnails[row.id] = this.thumbnails[row.id];
      }
      this.thumbnails = thumbnails;
      this.records = next;
      this.loadThumbnails();
    },
    async loadRecords(force = false) {
      // Click handlers pass an event object. Only an explicit true forces refresh.
      force = force === true;
      if (this.fetching) return;
      this.fetching = true;
      this.loading = true;
      this.error = "";
      const cachedRows = cachedResponse("/records?limit=200");
      const cachedCategories = cachedResponse("/categories");
      if (Array.isArray(cachedRows)) this.applyRecords(cachedRows);
      if (Array.isArray(cachedCategories)) this.categories = cachedCategories;
      try {
        const results = await Promise.allSettled([
          request("/records?limit=200", { force }).then((rows) => {
            this.applyRecords(rows);
            this.loading = false;
          }),
          request("/categories", { force }).then((cats) => {
            this.categories = cats;
            if (this.filter && !cats.some((c) => c.id === this.filter)) this.filter = "";
          }),
        ]);
        const failure = results.find((result) => result.status === "rejected");
        if (failure) this.error = failure.reason.message;
      } catch (e) {
        this.error = e.message;
      } finally {
        this.loading = false;
        this.fetching = false;
      }
    },
    async loadThumbnails() {
      const generation = ++this.thumbnailGeneration;
      const isActive = () =>
        this.pageVisible && this.thumbnailGeneration === generation;
      const pending = this.records.filter(
        (record) => record.images?.length && !this.thumbnails[record.id],
      );
      await forEachConcurrent(pending, 4, async (record) => {
        try {
          const imageId = record.images[0].id;
          const thumbnail = await privateImage(imageId);
          if (isActive() && this.records.some(
            (row) => row.id === record.id && row.images?.[0]?.id === imageId,
          )) this.thumbnails[record.id] = thumbnail;
        } catch {
          /* Keep the food illustration when a private photo cannot load. */
        }
      }, isActive);
    },
    async openRecord(r) {
      this.selected = r;
      this.detailImages = [];
      this.photoError = "";
      this.loadingPhotos = true;
      try {
        const images = await Promise.all(
          (r.images || []).map((image) => privateImage(image.id)),
        );
        if (this.selected?.id === r.id) this.detailImages = images;
      } catch (e) {
        if (this.selected?.id === r.id) this.photoError = e.message;
      } finally {
        if (this.selected?.id === r.id) this.loadingPhotos = false;
      }
    },
    async previewRecord(record) {
      if (!record.images?.length) {
        this.openRecord(record);
        return;
      }
      uni.showLoading({ title: "正在加载图片", mask: true });
      try {
        const images = await Promise.all(
          record.images.map((image) => privateImageFile(image.id)),
        );
        uni.hideLoading();
        uni.previewImage({ urls: images, current: 0 });
      } catch (e) {
        uni.hideLoading();
        toast(e.message);
      }
    },
    preview(index) {
      const images = this.selected?.images || [];
      if (!images.length) return;
      this.previewPrivateImages(images, index);
    },
    async previewPrivateImages(images, current) {
      uni.showLoading({ title: "正在加载图片", mask: true });
      try {
        const paths = await Promise.all(
          images.map((image) => privateImageFile(image.id)),
        );
        uni.hideLoading();
        uni.previewImage({ urls: paths, current });
      } catch (e) {
        uni.hideLoading();
        toast(e.message);
      }
    },
    editRecord(record) {
      this.selected = null;
      uni.navigateTo({
        url: `/pages/record-add/index?id=${encodeURIComponent(record.id)}`,
      });
    },
    profile() {
      uni.reLaunch({ url: "/pages/profile/index" });
    },
    addRecord() {
      uni.navigateTo({ url: "/pages/record-add/index" });
    },
    recordMenu(record) {
      uni.showActionSheet({
        itemList: ["编辑记录", "查看详情", "删除记录"],
        success: ({ tapIndex }) => {
          if (tapIndex === 0) {
            this.editRecord(record);
            return;
          }
          if (tapIndex === 1) {
            this.openRecord(record);
            return;
          }
          uni.showModal({
            title: "删除记录",
            content: `确定删除“${this.mealTitle(record)}”这次用餐记录？`,
            confirmColor: "#bb6658",
            success: async (r) => {
              if (!r.confirm) return;
              try {
                await request(`/records/${record.id}`, { method: "DELETE" });
                this.records = this.records.filter(
                  (item) => item.id !== record.id,
                );
                toast("记录已删除");
              } catch (e) {
                toast(e.message);
              }
            },
          });
        },
      });
    },
  },
};
</script>
<style scoped>
.records-screen {
  background: #fdfcf9;
  padding-left: 20px;
  padding-right: 20px;
}
.records-screen .page-header {
  margin-bottom: 8px;
}
.little-brand {
  width: 36px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  font-family: serif;
  color: #8b7e6c;
  font-size: 18px;
  line-height: 1.2;
}
.little-brand text {
  font-family: inherit;
  font-size: 6px;
  white-space: nowrap;
  letter-spacing: 1px;
  margin-top: 2px;
}
.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 37px;
  background: #f0efec;
  border-radius: 9px;
  padding: 0 11px;
}
.search-input {
  font-size: 12px;
  flex: 1;
  min-width: 0;
}
.clear-search {
  width: 20px;
  height: 28px;
}
.filter-scroll {
  white-space: nowrap;
  width: 100%;
  margin-top: 16px;
}
.filter-row {
  display: flex;
  gap: 9px;
  width: max-content;
  padding: 0 1px 5px;
}
.filter-pill {
  padding: 7px 12px;
  border-radius: 20px;
  font-size: 11px;
  background: #f3f0e9;
  color: #6b6356;
  cursor: pointer;
}
.filter-pill.active {
  background: #ffd748;
  color: #48391b;
  font-weight: 600;
}
.list-caption {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: #b3aa9a;
  margin: 15px 1px 7px;
}
.record-row {
  display: flex;
  gap: 13px;
  padding: 17px 0;
  border-bottom: 1px solid #eeeae2;
  cursor: pointer;
}
.record-cover {
  width: 91px;
  height: 104px;
  flex: none;
  border-radius: 11px;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}
.food-photo {
  width: 100%;
  height: 100%;
}
.food-placeholder {
  width: 80%;
  height: 80%;
}
.photo-dot {
  position: absolute;
  bottom: 5px;
  left: 6px;
  background: #fffdf4da;
  display: flex;
  gap: 3px;
  align-items: center;
  border-radius: 8px;
  padding: 2px 5px;
  font-size: 8px;
}
.record-content {
  flex: 1;
  min-width: 0;
}
.record-title-row {
  display: flex;
  align-items: center;
  height: 22px;
  justify-content: space-between;
  gap: 5px;
}
.record-name {
  font-size: 14px;
  font-weight: 650;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.row-more {
  width: 22px;
  height: 25px;
  margin-right: -3px;
}
.record-shop {
  display: block;
  color: #a19889;
  font-size: 10px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  margin: 3px 0 8px;
}
.rating-row {
  display: flex;
  align-items: center;
  gap: 5px;
}
.meal-dish-summary {
  display: block;
  margin-top: 7px;
  color: #948674;
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rating-face {
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: #ffe17c;
  color: #8f6a1c;
  font-size: 16px;
  line-height: 13px;
  text-align: center;
  position: relative;
}
.rating-face:before {
  content: "••";
  position: absolute;
  left: 4px;
  top: -4px;
  font-size: 9px;
  letter-spacing: 2px;
}
.rating-face.bad {
  background: #f4baa6;
  color: #ae5044;
}
.rating-face.ok {
  background: #e9ddbe;
  color: #8c7c52;
}
.rating-label {
  font-size: 10px;
  color: #ae975d;
}
.rating-label.bad {
  color: #be7566;
}
.record-location {
  display: flex;
  gap: 4px;
  align-items: center;
  color: #a49a8b;
  font-size: 9px;
  margin-top: 7px;
  height: 12px;
}
.record-location text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.record-location image {
  opacity: 0.5;
}
.record-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 9px;
  color: #b3aa9c;
}
.record-price {
  font-size: 12px;
  color: #615744;
  font-weight: 550;
}
.list-end {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 9px;
  color: #c1b5a3;
  padding-top: 30px;
}
.list-end view {
  width: 20px;
  height: 1px;
  background: #e7decd;
}
.empty-add {
  max-width: 180px;
  margin: 24px auto;
}
.records-screen .filter-scroll,
.records-screen .search-box,
.records-screen .list-caption {
  flex-shrink: 0;
}
.records-screen .page-scroll {
  margin-bottom: 8px;
}
.record-list {
  padding-right: 1px;
}
.record-cover {
  cursor: zoom-in;
}
</style>
