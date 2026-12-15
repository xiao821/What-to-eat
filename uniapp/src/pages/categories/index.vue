<template>
  <view class="screen with-nav categories-screen">
    <view class="page-header"
      ><button class="icon-btn" aria-label="返回记录" @click="home">
        <AppIcon name="back" /></button
      ><text class="header-title">分类管理</text
      ><view class="header-spacer"></view
    ></view>
    <view class="category-intro"
      ><text>给每一种好味道，找到位置</text
      ><text class="category-count">{{ categories.length }} 个分类</text></view
    >
    <view v-if="error" class="error-box" @click="load"
      >{{ error }} · 点击重试</view
    >
    <view v-if="loading" class="empty-state">正在整理分类…</view>
    <view v-else class="category-grid">
      <view
        v-for="item in categories"
        :key="item.id"
        :class="['category-item', { deleting }]"
        @click="selectCategory(item)"
      >
        <view
          class="food-tile"
          :style="{ background: foodVisual(item.name).color }"
          ><image :src="foodSrc(item.name)" mode="aspectFit" /><view
            v-if="deleting"
            class="delete-badge"
            >−</view
          ></view
        >
        <text>{{ item.name }}</text>
      </view>
    </view>
    <view v-if="!loading && !categories.length" class="empty-state"
      >还没有分类，添加一个吧。</view
    >
    <view class="category-actions"
      ><button class="yellow-button" @click="showAdd = true">添加分类</button
      ><button
        :class="['outline-button delete-toggle', { editing: deleting }]"
        @click="deleting = !deleting"
      >
        {{ deleting ? "完成" : "删除分类" }}</button
      ><text class="category-tip">{{
        deleting
          ? "点击分类右上角，删除不需要的分类"
          : "点击分类，查看对应的饮食记录"
      }}</text></view
    >
    <BottomNav active="categories" />
    <view v-if="showAdd" class="sheet-shade" @click.self="showAdd = false"
      ><view class="sheet"
        ><view class="sheet-heading"
          ><text>添加分类</text
          ><button class="icon-btn" aria-label="关闭" @click="showAdd = false">
            <AppIcon name="close" /></button></view
        ><text class="form-label">分类名称</text
        ><input
          v-model="name"
          class="soft-input"
          maxlength="40"
          placeholder="比如：轻食、家常菜"
          @confirm="add"
        /><view class="category-preview"
          ><view
            class="food-tile"
            :style="{ background: foodVisual(name).color }"
            ><image :src="foodSrc(name)" /></view
          ><text>为它挑一个好味道的图标</text></view
        ><button
          class="yellow-button"
          :disabled="saving || !name.trim()"
          @click="add"
        >
          {{ saving ? "保存中…" : "保存分类" }}
        </button></view
      ></view
    >
  </view>
</template>
<script>
import AppIcon from "../../components/AppIcon.vue";
import BottomNav from "../../components/BottomNav.vue";
import { foodVisual, foodSrc } from "../../lib/visuals";
import { request } from "../../lib/api";
import { guardAuth, toast } from "../../lib/common";
export default {
  components: { AppIcon, BottomNav },
  data() {
    return {
      categories: [],
      loading: true,
      error: "",
      deleting: false,
      showAdd: false,
      name: "",
      saving: false,
    };
  },
  onLoad() {
    if (guardAuth()) this.load();
  },
  methods: {
    foodVisual,
    foodSrc,
    home() {
      uni.reLaunch({ url: "/pages/records/index" });
    },
    async load() {
      this.loading = true;
      this.error = "";
      try {
        this.categories = await request("/categories");
      } catch (e) {
        this.error = e.message;
      } finally {
        this.loading = false;
      }
    },
    selectCategory(item) {
      if (this.deleting) {
        this.remove(item);
        return;
      }
      uni.setStorageSync("chi-le-me-filter", item.id);
      this.home();
    },
    async add() {
      if (this.saving || !this.name.trim()) return;
      this.saving = true;
      try {
        const item = await request("/categories", {
          method: "POST",
          data: { name: this.name.trim() },
        });
        this.categories.push(item);
        this.showAdd = false;
        this.name = "";
        toast("分类已添加");
      } catch (e) {
        toast(e.message);
      } finally {
        this.saving = false;
      }
    },
    remove(item) {
      uni.showModal({
        title: "删除分类",
        content: `删除“${item.name}”？原有记录会保留。`,
        confirmColor: "#ba6658",
        success: async (r) => {
          if (!r.confirm) return;
          try {
            await request(`/categories/${item.id}`, { method: "DELETE" });
            this.categories = this.categories.filter((c) => c.id !== item.id);
          } catch (e) {
            toast(e.message);
          }
        },
      });
    },
  },
};
</script>
<style scoped>
.categories-screen {
  background: linear-gradient(#fffdf7, #fffaf0);
}
.category-intro {
  display: flex;
  justify-content: space-between;
  color: #a49a8b;
  font-size: 11px;
  margin: 7px 2px 25px;
}
.category-count {
  font-size: 10px;
}
.category-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px 24px;
  padding: 0 6px;
}
.category-item {
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 9px;
  cursor: pointer;
  font-size: 12px;
  color: #4e463b;
}
.food-tile {
  width: 100%;
  aspect-ratio: 1;
  max-width: 88px;
  border-radius: 17px;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  box-shadow: inset 0 1px 2px #ffffffa8;
}
.food-tile image {
  width: 83%;
  height: 83%;
}
.category-item:nth-child(3n + 2) .food-tile {
  transform: rotate(-2deg);
}
.category-item:nth-child(3n) .food-tile {
  transform: rotate(2deg);
}
.category-actions {
  padding: 32px 8px 6px;
}
.delete-toggle {
  margin-top: 12px;
  color: #c97869;
  border-color: #eddbd1;
}
.delete-toggle.editing {
  color: #756041;
  border-color: #dbcfad;
}
.category-tip {
  display: block;
  text-align: center;
  color: #b7ad9c;
  font-size: 10px;
  margin-top: 13px;
}
.delete-badge {
  position: absolute;
  right: -6px;
  top: -6px;
  width: 23px;
  height: 23px;
  background: #df7869;
  border: 3px solid #fffdf6;
  color: white;
  line-height: 16px;
  text-align: center;
  border-radius: 50%;
  font-size: 21px;
}
.category-preview {
  display: flex;
  align-items: center;
  gap: 15px;
  margin: 20px 0 25px;
  color: #a29785;
  font-size: 12px;
}
.category-preview .food-tile {
  width: 60px;
  height: 60px;
}
</style>
