<template>
  <view class="screen add-screen">
    <view class="page-header"
      ><button class="icon-btn" aria-label="返回" @click="back">
        <AppIcon name="back" /></button
      ><text class="header-title">记下这一餐</text
      ><view class="header-spacer"></view
    ></view>
    <view class="add-intro"
      ><view
        ><text class="add-title">今天，吃了什么？</text
        ><text class="add-caption">把喜欢的味道，留在这里。</text></view
      ><image
        :src="foodSrc(selectedCategory?.name || form.dish_name || '米饭')"
    /></view>
    <view class="form-card">
      <view class="field"
        ><text class="form-label">菜名 <text class="required">*</text></text
        ><input
          v-model="form.dish_name"
          class="soft-input"
          maxlength="120"
          placeholder="比如：酸汤面"
      /></view>
      <view class="field"
        ><text class="form-label">店铺</text
        ><input
          v-model="form.shop_name"
          class="soft-input"
          maxlength="120"
          placeholder="在哪家店吃的？"
      /></view>
      <view class="field split-row"
        ><view
          ><text class="form-label">分类</text
          ><picker :range="categoryNames" @change="chooseCategory"
            ><view class="picker-value"
              >{{ selectedCategory?.name || "选择分类" }} <text>⌄</text></view
            ></picker
          ></view
        ><view
          ><text class="form-label">价格（元）</text
          ><view class="price-wrap"
            ><text>¥</text
            ><input
              v-model="price"
              type="digit"
              placeholder="0.00" /></view></view
      ></view>
      <view class="field"
        ><text class="form-label">这顿感觉怎么样？</text
        ><view class="rating-options"
          ><view
            v-for="r in ratings"
            :key="r.value"
            :class="[
              'rating-option',
              r.value,
              { active: form.rating === r.value },
            ]"
            @click="form.rating = r.value"
            ><view class="face">{{
              r.value === "good" ? "◡" : r.value === "bad" ? "⌢" : "−"
            }}</view
            ><text>{{ r.label }}</text></view
          ></view
        ></view
      >
      <view class="field"
        ><text class="form-label">用餐日期</text
        ><picker mode="date" :value="date" @change="date = $event.detail.value"
          ><view class="picker-value"
            ><view class="value-icon"
              ><AppIcon name="calendar" :size="16" /><text>{{
                date
              }}</text></view
            ><text>⌄</text></view
          ></picker
        ></view
      >
      <view class="field"
        ><text class="form-label">位置 <text class="optional">选填</text></text
        ><input
          v-model="form.location_text"
          class="soft-input"
          maxlength="200"
          placeholder="商圈、街道，或者家里的餐桌"
      /></view>
      <view class="field"
        ><text class="form-label">备注 <text class="optional">选填</text></text
        ><textarea
          v-model="form.notes"
          class="soft-textarea"
          maxlength="2000"
          placeholder="口味、分量，或者这顿饭的小心情…"
        />
      </view>
      <view class="field"
        ><view class="photo-label"
          ><text class="form-label">留下好味道</text
          ><text>{{ photos.length }} / 5</text></view
        ><view class="photo-row"
          ><view
            v-for="(path, index) in photos"
            :key="path"
            class="photo-preview"
            ><image :src="path" mode="aspectFill" /><button
              aria-label="移除照片"
              @click="removePhoto(index)"
            >
              ×
            </button></view
          ><view v-if="photos.length < 5" class="add-photo" @click="pickPhoto"
            ><AppIcon name="camera" :size="24" /><text>添加照片</text></view
          ></view
        ></view
      >
    </view>
    <view v-if="error" class="error-box">{{ error }}</view
    ><button class="yellow-button save-button" :disabled="busy" @click="save">
      {{ busy ? "正在收好这份回忆…" : "保存记录" }}</button
    ><view class="add-private"
      ><AppIcon name="lock" :size="11" /><text>只属于你的饮食小记</text></view
    >
  </view>
</template>
<script>
import AppIcon from "../../components/AppIcon.vue";
import { foodSrc, foodVisual } from "../../lib/visuals";
import { request, uploadImage } from "../../lib/api";
import { guardAuth, toast } from "../../lib/common";
export default {
  components: { AppIcon },
  data() {
    const now = new Date();
    return {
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
  onLoad() {
    if (!guardAuth()) return;
    this.loadCategories();
  },
  methods: {
    foodSrc,
    foodVisual,
    back() {
      if (getCurrentPages().length > 1) uni.navigateBack();
      else uni.reLaunch({ url: "/pages/records/index" });
    },
    async loadCategories() {
      try {
        this.categories = await request("/categories");
        this.categoryNames = this.categories.map((item) => item.name);
      } catch (error) {
        this.error = `读取分类失败：${error.message}`;
      }
    },
    chooseCategory(event) {
      this.selectedCategory =
        this.categories[Number(event.detail.value)] || null;
      this.form.category_id = this.selectedCategory
        ? this.selectedCategory.id
        : null;
    },
    pickPhoto() {
      uni.chooseImage({
        count: 5 - this.photos.length,
        sizeType: ["compressed"],
        sourceType: ["album", "camera"],
        success: (result) => {
          this.photos = [...this.photos, ...result.tempFilePaths].slice(0, 5);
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
      if (this.busy) return;
      if (!this.form.dish_name.trim()) {
        this.error = "请先填写菜名。";
        return;
      }
      const amount = this.price.trim() ? Number(this.price.trim()) : null;
      if (
        amount !== null &&
        (!Number.isFinite(amount) || amount < 0 || amount > 999999)
      ) {
        this.error = "价格格式不正确。";
        return;
      }
      this.busy = true;
      this.error = "";
      try {
        const eatenAt = new Date(`${this.date}T12:00:00`).toISOString();
        const result = await request("/records", {
          method: "POST",
          data: {
            ...this.form,
            dish_name: this.form.dish_name.trim(),
            shop_name: this.form.shop_name.trim(),
            price_cents: amount === null ? null : Math.round(amount * 100),
            eaten_at: eatenAt,
          },
        });
        let imageError = "";
        for (const path of this.photos) {
          try {
            await uploadImage(result.id, path);
          } catch (error) {
            imageError = error.message;
            break;
          }
        }
        if (imageError) {
          uni.showModal({
            title: "记录已保存",
            content: `照片未全部上传：${imageError}`,
            showCancel: false,
            success: () => this.back(),
          });
        } else {
          toast("记录保存成功");
          setTimeout(() => this.back(), 350);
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
.save-button {
  margin-top: 25px;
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
</style>
