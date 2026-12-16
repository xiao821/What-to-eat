<template>
  <view class="screen fixed-screen add-screen">
    <view class="page-header">
      <button class="icon-btn" aria-label="返回" @click="back">
        <AppIcon name="back" />
      </button>
      <text class="header-title">
        {{ recordId ? "编辑这一餐" : "记下这一餐" }}
      </text>
      <view class="header-spacer"></view>
    </view>
    <scroll-view scroll-y class="page-scroll" :show-scrollbar="false">
      <view v-if="loadingRecord" class="empty-state">正在读取记录…</view>
      <view v-if="loadError" class="error-box" @click="loadRecord">
        {{ loadError }} · 点击重试
      </view>
      <view class="add-intro">
        <view>
          <text class="add-title">今天，吃了什么？</text>
          <text class="add-caption">把喜欢的味道，留在这里。</text>
        </view>
        <image
          :src="
            foodSrc(
              selectedCategory?.name || form.dish_name || '米饭',
              selectedCategory?.icon_key,
            )
          "
        />
      </view>
      <view
        class="form-card"
        :class="{ locked: busy || loadingRecord || !!loadError }"
      >
        <view class="field">
          <text class="form-label">
            菜名
            <text class="required">*</text>
          </text>
          <input
            v-model="form.dish_name"
            class="soft-input"
            maxlength="120"
            placeholder="比如：酸汤面"
          />
        </view>
        <view class="field">
          <text class="form-label">店铺</text>
          <input
            v-model="form.shop_name"
            class="soft-input"
            maxlength="120"
            placeholder="在哪家店吃的？"
          />
        </view>
        <view class="field split-row">
          <view>
            <text class="form-label">分类</text>
            <picker
              :range="categoryNames"
              :value="
                selectedCategory
                  ? categories.findIndex((c) => c.id === selectedCategory.id) +
                    1
                  : 0
              "
              @change="chooseCategory"
            >
              <view class="picker-value">
                {{ selectedCategory?.name || "选择分类" }}
                <text>⌄</text>
              </view>
            </picker>
          </view>
          <view>
            <text class="form-label">价格（元）</text>
            <view class="price-wrap">
              <text>¥</text>
              <input v-model="price" type="digit" placeholder="0.00" />
            </view>
          </view>
        </view>
        <view class="field">
          <text class="form-label">这顿感觉怎么样？</text>
          <view class="rating-options">
            <view
              v-for="r in ratings"
              :key="r.value"
              :class="[
                'rating-option',
                r.value,
                { active: form.rating === r.value },
              ]"
              @click="form.rating = r.value"
            >
              <view class="face">
                {{ r.value === "good" ? "◡" : r.value === "bad" ? "⌢" : "−" }}
              </view>
              <text>{{ r.label }}</text>
            </view>
          </view>
        </view>
        <view class="field">
          <text class="form-label">用餐日期</text>
          <picker
            mode="date"
            :value="date"
            @change="date = $event.detail.value"
          >
            <view class="picker-value">
              <view class="value-icon">
                <AppIcon name="calendar" :size="16" />
                <text>{{ date }}</text>
              </view>
              <text>⌄</text>
            </view>
          </picker>
        </view>
        <view class="field">
          <text class="form-label">
            位置
            <text class="optional">选填</text>
          </text>
          <input
            v-model="form.location_text"
            class="soft-input"
            maxlength="200"
            placeholder="商圈、街道，或者家里的餐桌"
          />
        </view>
        <view class="field">
          <text class="form-label">
            备注
            <text class="optional">选填</text>
          </text>
          <textarea
            v-model="form.notes"
            class="soft-textarea"
            maxlength="2000"
            placeholder="口味、分量，或者这顿饭的小心情…"
          />
        </view>
        <view class="field">
          <view class="photo-label">
            <text class="form-label">留下好味道</text>
            <text>{{ photos.length + existingPhotos.length }} / 5</text>
          </view>
          <view class="photo-row">
            <view
              v-for="image in existingPhotos"
              :key="image.id"
              class="photo-preview"
            >
              <image
                v-if="image.src"
                :src="image.src"
                mode="aspectFill"
                @click="previewExisting(image)"
              />
              <view v-else class="photo-fallback">
                <AppIcon name="camera" />
              </view>
              <button aria-label="移除已有照片" @click="removeExisting(image)">
                ×
              </button>
            </view>
            <view
              v-for="(path, index) in photos"
              :key="path"
              class="photo-preview"
            >
              <image :src="path" mode="aspectFill" />
              <button aria-label="移除照片" @click="removePhoto(index)">
                ×
              </button>
            </view>
            <view
              v-if="photos.length + existingPhotos.length < 5"
              class="add-photo"
              @click="pickPhoto"
            >
              <AppIcon name="camera" :size="24" />
              <text>添加照片</text>
            </view>
          </view>
        </view>
      </view>
      <view v-if="error" class="error-box">{{ error }}</view>
    </scroll-view>
    <view class="fixed-actions">
      <button
        class="yellow-button"
        :disabled="busy || loadingRecord || !!loadError"
        @click="save"
      >
        {{ busy ? "正在保存…" : recordId ? "保存修改" : "保存记录" }}
      </button>
      <view class="add-private">
        <AppIcon name="lock" :size="11" />
        <text>只属于你的饮食小记</text>
      </view>
    </view>
  </view>
</template>
<script>
import AppIcon from "../../components/AppIcon.vue";
import { foodSrc } from "../../lib/visuals";
import {
  request,
  uploadImage,
  privateImage,
  privateImageFile,
} from "../../lib/api";
import { guardAuth, toast } from "../../lib/common";
import { localDate, recordPayload } from "../../lib/records";
export default {
  components: { AppIcon },
  data() {
    const now = new Date();
    return {
      recordId: null,
      loadingRecord: false,
      loadError: "",
      existingPhotos: [],
      originalRecord: null,
      categories: [],
      categoryNames: [],
      selectedCategory: null,
      date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
      price: "",
      photos: [],
      busy: false,
      error: "",
      ratings: [
        { value: "good", label: "好吃" },
        { value: "ok", label: "一般" },
        { value: "bad", label: "踩雷" },
      ],
      form: {
        dish_name: "",
        shop_name: "",
        category_id: null,
        rating: "good",
        location_text: "",
        notes: "",
      },
    };
  },
  async onLoad(options) {
    if (!guardAuth()) return;
    this.recordId = options?.id || null;
    this.loadingRecord = !!this.recordId;
    await this.loadCategories();
    if (this.recordId) await this.loadRecord();
  },
  onUnload() {
    clearTimeout(this.returnTimer);
  },
  methods: {
    async loadRecord() {
      this.loadingRecord = true;
      this.loadError = "";
      try {
        const record = await request(`/records/${this.recordId}`);
        this.originalRecord = record;
        for (const key of Object.keys(this.form))
          this.form[key] = record[key] ?? (key === "category_id" ? null : "");
        this.price =
          record.price_cents == null
            ? ""
            : (record.price_cents / 100).toFixed(2);
        this.date = localDate(record.eaten_at);
        this.selectedCategory =
          this.categories.find((c) => c.id === record.category_id) || null;
        this.existingPhotos = (record.images || []).map((image) => ({
          ...image,
          src: "",
        }));
        for (const image of this.existingPhotos) {
          try {
            image.src = await privateImage(image.id);
          } catch {}
        }
      } catch (e) {
        this.loadError = e.message;
      } finally {
        this.loadingRecord = false;
      }
    },
    async previewExisting(image) {
      const available = this.existingPhotos.filter((photo) => photo.src);
      if (!image.src || !available.length) return;
      uni.showLoading({ title: "正在加载图片", mask: true });
      try {
        const urls = await Promise.all(
          available.map((photo) => privateImageFile(photo.id)),
        );
        uni.hideLoading();
        const current = available.findIndex((photo) => photo.id === image.id);
        uni.previewImage({ urls, current });
      } catch (e) {
        uni.hideLoading();
        toast(e.message);
      }
    },
    removeExisting(image) {
      uni.showModal({
        title: "删除照片",
        content: "保存修改时将删除这张照片。",
        success: (r) => {
          if (r.confirm)
            this.existingPhotos = this.existingPhotos.filter(
              (p) => p.id !== image.id,
            );
        },
      });
    },
    foodSrc,
    back() {
      if (getCurrentPages().length > 1) uni.navigateBack();
      else uni.reLaunch({ url: "/pages/records/index" });
    },
    async loadCategories() {
      try {
        this.categories = await request("/categories");
        this.categoryNames = [
          "未分类",
          ...this.categories.map((item) => item.name),
        ];
      } catch (error) {
        this.error = `读取分类失败：${error.message}`;
      }
    },
    chooseCategory(event) {
      this.selectedCategory =
        this.categories[Number(event.detail.value) - 1] || null;
      this.form.category_id = this.selectedCategory
        ? this.selectedCategory.id
        : null;
    },
    pickPhoto() {
      uni.chooseImage({
        count: 5 - this.photos.length - this.existingPhotos.length,
        sizeType: ["compressed"],
        sourceType: ["album", "camera"],
        success: (result) => {
          this.photos = [...this.photos, ...result.tempFilePaths].slice(
            0,
            5 - this.existingPhotos.length,
          );
        },
        fail: (result) => {
          if (!/cancel/i.test(result.errMsg || "")) toast("无法选择图片");
        },
      });
    },
    removePhoto(index) {
      this.photos.splice(index, 1);
    },
    async save() {
      if (this.busy || this.loadingRecord || this.loadError) return;
      if (!this.form.dish_name.trim()) {
        this.error = "请先填写菜名。";
        return;
      }
      this.busy = true;
      this.error = "";
      try {
        const payload = recordPayload(
          this.form,
          this.price,
          this.date,
          this.originalRecord,
        );
        const result = await request(
          this.recordId ? `/records/${this.recordId}` : "/records",
          { method: this.recordId ? "PATCH" : "POST", data: payload },
        );
        const savedId = this.recordId || result.id;
        this.recordId = savedId;
        const previous = this.originalRecord?.images || [];
        const retained = new Set(this.existingPhotos.map((p) => p.id));
        for (const image of previous)
          if (!retained.has(image.id))
            await request(`/images/${image.id}`, { method: "DELETE" });
        this.originalRecord = {
          ...payload,
          images: this.existingPhotos.map(({ src, ...image }) => image),
        };
        let imageError = "";
        while (this.photos.length) {
          const path = this.photos[0];
          try {
            const image = await uploadImage(savedId, path);
            this.existingPhotos.push({ ...image, src: path });
            this.originalRecord.images.push(image);
            this.photos.shift();
          } catch (error) {
            imageError = error.message;
            break;
          }
        }
        if (imageError) {
          uni.showModal({
            title: "记录已保存",
            content: `文字已保存，照片未全部上传：${imageError}。可留在此页重试，不会重复创建记录。`,
            confirmText: "留在此页",
            cancelText: "返回列表",
            success: (result) => {
              if (!result.confirm) this.back();
            },
          });
        } else {
          toast("记录保存成功");
          this.returnTimer = setTimeout(() => this.back(), 350);
        }
      } catch (error) {
        this.error = error.message || "保存失败。";
      } finally {
        this.busy = false;
      }
    },
  },
};
</script>
<style scoped>
.add-screen {
  background: #fffdf6;
  padding-bottom: 40px;
}
.add-intro {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 2px 5px 21px;
}
.add-title {
  font-size: 22px;
  font-weight: 750;
  display: block;
}
.add-caption {
  display: block;
  margin-top: 9px;
  color: #b2a18a;
  font-size: 11px;
}
.add-intro image {
  width: 73px;
  height: 73px;
}
.form-card {
  padding: 4px 17px 10px;
  background: #fffefb;
  border: 1px solid #efe8db;
  border-radius: 19px;
}
.field {
  padding: 16px 0;
  border-bottom: 1px solid #f3eee4;
}
.field:last-child {
  border: 0;
}
.required {
  color: #d19b4e;
}
.optional {
  font-size: 10px;
  color: #b8ac99;
  margin-left: 4px;
}
.soft-input {
  background: #f8f5ed;
  border-color: transparent;
  font-size: 13px;
  height: 43px;
}
.split-row {
  display: flex;
  gap: 15px;
}
.split-row > view {
  flex: 1;
  min-width: 0;
}
.picker-value {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 43px;
  background: #f8f5ed;
  border-radius: 12px;
  padding: 0 12px;
  font-size: 12px;
  color: #756a56;
}
.price-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 43px;
  background: #f8f5ed;
  border-radius: 12px;
  padding: 0 12px;
  color: #b59652;
}
.price-wrap input {
  flex: 1;
  min-width: 0;
  font-size: 14px;
}
.rating-options {
  display: flex;
  gap: 9px;
}
.rating-option {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  background: #f8f5ed;
  border: 1px solid transparent;
  border-radius: 12px;
  padding: 11px 0;
  font-size: 12px;
  color: #948674;
  cursor: pointer;
}
.rating-option.active {
  background: #fff4cd;
  border-color: #f0d983;
  color: #836625;
}
.face {
  width: 22px;
  height: 22px;
  line-height: 18px;
  text-align: center;
  font-size: 19px;
  background: #f5df9e;
  border-radius: 50%;
  position: relative;
}
.face:before {
  content: "••";
  position: absolute;
  left: 5px;
  top: -3px;
  font-size: 9px;
  letter-spacing: 3px;
}
.bad .face {
  background: #f4ccb8;
}
.ok .face {
  background: #e8dec3;
}
.value-icon {
  display: flex;
  gap: 8px;
  align-items: center;
}
.value-icon image {
  opacity: 0.5;
}
.soft-textarea {
  background: #f8f5ed;
  border-radius: 12px;
  padding: 13px;
  width: 100%;
  height: 95px;
  font-size: 12px;
  line-height: 1.6;
}
.photo-label {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: #bcad94;
}
.photo-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.photo-preview,
.add-photo {
  width: 75px;
  height: 75px;
  position: relative;
  border-radius: 13px;
  overflow: hidden;
  background: #f8f1df;
}
.photo-preview image {
  width: 100%;
  height: 100%;
}
.photo-preview button {
  position: absolute;
  right: 3px;
  top: 3px;
  width: 20px;
  height: 20px;
  line-height: 18px;
  border-radius: 50%;
  background: #392e22a8;
  color: white;
  font-size: 17px;
  padding: 0;
}
.add-photo {
  display: flex;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  border: 1px dashed #decfaf;
  cursor: pointer;
}
.add-photo text {
  font-size: 9px;
  color: #b5a17d;
}
.add-photo image {
  opacity: 0.6;
}
.add-private {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 10px;
  color: #bdaf95;
  padding-top: 16px;
}
.add-private image {
  opacity: 0.35;
}
.add-screen.fixed-screen {
  padding-bottom: 0;
}
.add-screen .add-intro {
  padding-top: 5px;
}
.add-screen .page-scroll {
  padding-bottom: 12px;
}
.add-screen .fixed-actions {
  padding-bottom: calc(16px + env(safe-area-inset-bottom));
}
.add-private {
  padding-top: 10px;
}
.photo-fallback {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f2eadb;
}
.form-card.locked {
  pointer-events: none;
  opacity: 0.65;
}
</style>
