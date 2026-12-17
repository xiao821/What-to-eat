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
              selectedCategory?.name || dishes[0]?.dish_name || '米饭',
              selectedCategory?.icon_key,
            )
          "
        />
      </view>
      <view
        class="form-card"
        :class="{ locked: busy || loadingRecord || !!loadError }"
      >
        <view class="field dishes-field">
          <view class="dishes-heading">
            <text class="form-label">这顿吃了什么 <text class="required">*</text></text>
            <text class="dish-count">{{ dishes.length }} 道</text>
          </view>
          <view v-for="(dish, index) in dishes" :key="dish.key" class="dish-card">
            <view class="dish-card-heading">
              <text>菜品 {{ index + 1 }}</text>
              <button v-if="dishes.length > 1" class="remove-dish" @click="removeDish(index)">移除</button>
            </view>
            <input v-model="dish.dish_name" class="soft-input" maxlength="120" placeholder="比如：烤生蚝、炒米粉" />
            <input v-model="dish.stall_name" class="soft-input stall-input" maxlength="120" placeholder="档口 / 摊位（选填）" />
            <view class="split-row dish-options">
              <view>
                <text class="form-label">分类</text>
                <picker :range="categoryNames" :value="dish.category_id ? categories.findIndex((c) => c.id === dish.category_id) + 1 : 0" @change="chooseDishCategory(index, $event)">
                  <view class="picker-value">{{ dishCategoryName(dish) }}<text>⌄</text></view>
                </picker>
              </view>
              <view>
                <text class="form-label">这道菜</text>
                <view class="dish-rating-options">
                  <text v-for="r in ratings" :key="r.value" :class="[{ active: dish.rating === r.value }, r.value]" @click="dish.rating = r.value">{{ r.label }}</text>
                </view>
              </view>
            </view>
          </view>
          <button class="add-dish-button" @click="addDish">＋ 再加一道菜</button>
        </view>
        <view class="field">
          <text class="form-label">用餐地点 / 店铺</text>
          <input
            v-model="form.shop_name"
            class="soft-input"
            maxlength="120"
            placeholder="在哪家店吃的？"
          />
        </view>
        <view class="field">
          <text class="form-label">本次总花费（元）</text>
            <view class="price-wrap">
              <text>¥</text>
              <input v-model="price" type="digit" placeholder="0.00" />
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
import { forEachConcurrent } from "../../lib/concurrency";
import { localDate, recordPayload } from "../../lib/records";
export default {
  components: { AppIcon },
  data() {
    const now = new Date();
    return {
      recordId: null,
      loadingRecord: false,
      photoGeneration: 0,
      loadError: "",
      existingPhotos: [],
      originalRecord: null,
      categories: [],
      categoryNames: [],
      selectedCategory: null,
      dishes: [{ key: 1, dish_name: "", category_id: null, rating: "good", stall_name: "" }],
      nextDishKey: 2,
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
    await Promise.all([
      this.loadCategories(),
      this.recordId ? this.loadRecord() : Promise.resolve(),
    ]);
  },
  onUnload() {
    this.photoGeneration++;
    clearTimeout(this.returnTimer);
  },
  methods: {
    async loadRecord() {
      const generation = ++this.photoGeneration;
      this.loadingRecord = true;
      this.loadError = "";
      try {
        const record = await request(`/records/${this.recordId}`);
        if (generation !== this.photoGeneration) return;
        this.originalRecord = record;
        for (const key of Object.keys(this.form))
          this.form[key] = record[key] ?? (key === "category_id" ? null : "");
        const savedDishes = record.dishes?.length
          ? record.dishes
          : [{ dish_name: record.dish_name, category_id: record.category_id, rating: record.rating }];
        this.dishes = savedDishes.map((dish, index) => ({
          key: index + 1,
          dish_name: dish.dish_name || "",
          category_id: dish.category_id || null,
          rating: dish.rating || "good",
          stall_name: dish.stall_name || "",
        }));
        this.nextDishKey = this.dishes.length + 1;
        this.price =
          record.price_cents == null
            ? ""
            : (record.price_cents / 100).toFixed(2);
        this.date = localDate(record.eaten_at);
        this.selectedCategory = this.categories.find((c) => c.id === this.dishes[0]?.category_id) || null;
        this.existingPhotos = (record.images || []).map((image) => ({
          ...image,
          src: "",
        }));
        // Photos update separately so a slow download never locks the form.
        forEachConcurrent(this.existingPhotos, 4, async (image) => {
          try {
            const src = await privateImage(image.id);
            if (generation === this.photoGeneration) image.src = src;
          } catch {}
        }, () => generation === this.photoGeneration);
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
        this.selectedCategory = this.categories.find((item) => item.id === this.dishes[0]?.category_id) || null;
      } catch (error) {
        this.error = `读取分类失败：${error.message}`;
      }
    },
    dishCategoryName(dish) {
      return this.categories.find((category) => category.id === dish.category_id)?.name || "选择分类";
    },
    chooseDishCategory(index, event) {
      const category = this.categories[Number(event.detail.value) - 1] || null;
      this.dishes[index].category_id = category?.id || null;
      if (index === 0) this.selectedCategory = category;
    },
    addDish() {
      if (this.dishes.length >= 20) return toast("一顿最多添加 20 道菜");
      this.dishes.push({ key: this.nextDishKey++, dish_name: "", category_id: null, rating: "good", stall_name: "" });
    },
    removeDish(index) {
      this.dishes.splice(index, 1);
      if (index === 0) this.selectedCategory = this.categories.find((category) => category.id === this.dishes[0]?.category_id) || null;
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
      if (!this.dishes.length || this.dishes.some((dish) => !dish.dish_name.trim())) {
        this.error = "请填写每道菜的名称，或移除空白菜品。";
        return;
      }
      this.busy = true;
      this.error = "";
      try {
        const mealForm = {
          ...this.form,
          dish_name: this.dishes[0].dish_name,
          category_id: this.dishes[0].category_id,
          rating: this.dishes[0].rating,
          dishes: this.dishes.map(({ dish_name, category_id, rating, stall_name }) => ({ dish_name: dish_name.trim(), category_id, rating, stall_name: stall_name.trim() })),
        };
        const payload = recordPayload(
          mealForm,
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
.dishes-heading,
.dish-card-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.dish-count,
.dish-card-heading,
.remove-dish {
  color: #aa997a;
  font-size: 11px;
}
.dish-card {
  padding: 12px;
  margin-bottom: 10px;
  border: 1px solid #eee7d9;
  border-radius: 14px;
  background: #fffdf8;
}
.dish-card-heading {
  margin-bottom: 10px;
}
.remove-dish {
  width: auto;
  height: auto;
  margin: 0;
  padding: 3px 0 3px 10px;
  background: transparent;
  line-height: 1.4;
}
.dish-card > .soft-input + .soft-input {
  margin-top: 8px;
}
.stall-input {
  color: #766b59;
}
.dish-options {
  display: flex;
  gap: 10px;
  margin-top: 10px;
}
.dish-options > view {
  flex: 1;
  min-width: 0;
}
.dish-rating-options {
  display: flex;
  gap: 4px;
  height: 43px;
  align-items: stretch;
}
.dish-rating-options text {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-width: 0;
  border: 1px solid transparent;
  border-radius: 9px;
  background: #f8f5ed;
  color: #958a78;
  font-size: 10px;
}
.dish-rating-options text.active {
  border-color: #f0d983;
  background: #fff4cd;
  color: #836625;
}
.add-dish-button {
  width: 100%;
  height: 39px;
  margin: 0;
  border: 1px dashed #e6d8b8;
  border-radius: 12px;
  background: #fffaf0;
  color: #987e4b;
  font-size: 12px;
  line-height: 37px;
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
