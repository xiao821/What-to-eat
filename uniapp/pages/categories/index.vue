<template>
  <view class="screen with-nav fixed-screen categories-screen">
    <view class="page-header">
      <button class="icon-btn" aria-label="返回记录" @click="home">
        <AppIcon name="back" />
      </button>
      <text class="header-title">分类管理</text>
      <button
        class="icon-btn"
        :aria-label="editing ? '完成编辑' : '编辑分类图标'"
        @click="
          editing = !editing;
          deleting = false;
        "
      >
        <AppIcon :name="editing ? 'check' : 'settings'" :size="20" />
      </button>
    </view>
    <view class="category-intro">
      <text>
        {{ editing ? "点击分类，修改名称和图标" : "给每一种好味道，找到位置" }}
      </text>
      <text>{{ categories.length }} 个分类</text>
    </view>
    <scroll-view scroll-y class="page-scroll" :show-scrollbar="false">
      <view v-if="error" class="error-box" @click="load">
        {{ error }} · 点击重试
      </view>
      <view v-if="loading" class="empty-state">正在整理分类…</view>
      <view v-else class="category-grid">
        <view
          v-for="item in categories"
          :key="item.id"
          class="category-item"
          @click="selectCategory(item)"
        >
          <view
            class="food-tile"
            :style="{ background: foodVisual(item.name, item.icon_key).color }"
          >
            <image :src="foodSrc(item.name, item.icon_key)" mode="aspectFit" />
            <view v-if="deleting" class="delete-badge">−</view>
            <view v-else-if="editing" class="edit-badge">✎</view>
          </view>
          <text>{{ item.name }}</text>
        </view>
      </view>
      <view v-if="!loading && !categories.length" class="empty-state">
        还没有分类，添加一个吧。
      </view>
    </scroll-view>
    <view class="category-actions">
      <button class="yellow-button" @click="openEditor()">添加分类</button>
      <button
        :class="['outline-button delete-toggle', { editing: deleting }]"
        @click="
          deleting = !deleting;
          editing = false;
        "
      >
        {{ deleting ? "完成" : "删除分类" }}
      </button>
      <text v-if="deleting || editing" class="category-tip">
        {{
          deleting
            ? "点击分类右上角，删除不需要的分类"
            : "点击分类，即可重新选择图标"
        }}
      </text>
    </view>
    <BottomNav active="categories" />
    <view v-if="showAdd" class="sheet-shade" @click.self="showAdd = false">
      <view class="sheet category-sheet">
        <view class="sheet-heading">
          <text>{{ editingId ? "编辑分类" : "添加分类" }}</text>
          <button class="icon-btn" aria-label="关闭" @click="showAdd = false">
            <AppIcon name="close" />
          </button>
        </view>
        <scroll-view scroll-y class="page-scroll" :show-scrollbar="false">
          <view class="category-editor">
            <text class="form-label">分类名称</text>
            <input
              v-model="name"
              class="soft-input"
              maxlength="40"
              placeholder="比如：轻食、家常菜"
            />
            <view class="selected-icon">
              <view
                class="food-tile"
                :style="{ background: foodVisual(name, iconKey).color }"
              >
                <image :src="foodSrc(name, iconKey)" />
              </view>
              <view>
                <text>选择分类图标</text>
                <text class="muted">点击下方任意图标，保存后会同步到账号</text>
              </view>
            </view>
            <view class="icon-options">
              <view
                v-for="icon in iconOptions"
                :key="icon.key"
                :class="['icon-option', { chosen: iconKey === icon.key }]"
                @click="iconKey = icon.key"
              >
                <image :src="'/static/food/' + icon.key + '.svg'" />
                <text>{{ icon.name }}</text>
                <view v-if="iconKey === icon.key" class="icon-check">
                  <AppIcon name="check" :size="12" />
                </view>
              </view>
            </view>
          </view>
        </scroll-view>
        <view class="category-save">
          <button
            class="yellow-button"
            :disabled="saving || !name.trim()"
            @click="save"
          >
            {{ saving ? "保存中…" : "保存分类" }}
          </button>
        </view>
      </view>
    </view>
  </view>
</template>
<script>
import AppIcon from "../../components/AppIcon.vue";
import BottomNav from "../../components/BottomNav.vue";
import { foodVisual, foodSrc, iconOptions } from "../../lib/visuals";
import { request, cachedResponse } from "../../lib/api";
import { guardAuth, toast } from "../../lib/common";
export default {
  components: { AppIcon, BottomNav },
  data() {
    return {
      categories: [],
      loading: true,
      error: "",
      deleting: false,
      editing: false,
      editingId: null,
      showAdd: false,
      name: "",
      iconKey: "rice",
      saving: false,
      iconOptions,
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
      const cached = cachedResponse("/categories");
      if (Array.isArray(cached)) this.categories = cached;
      this.loading = !Array.isArray(cached) && !this.categories.length;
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
      if (this.editing) {
        this.openEditor(item);
        return;
      }
      uni.setStorageSync("chi-le-me-filter", item.id);
      this.home();
    },
    openEditor(item = null) {
      this.editingId = item?.id || null;
      this.name = item?.name || "";
      this.iconKey = foodVisual(this.name, item?.icon_key).key;
      this.showAdd = true;
    },
    async save() {
      if (this.saving || !this.name.trim()) return;
      this.saving = true;
      try {
        const item = await request(
          this.editingId ? `/categories/${this.editingId}` : "/categories",
          {
            method: this.editingId ? "PATCH" : "POST",
            data: { name: this.name.trim(), icon_key: this.iconKey },
          },
        );
        if (this.editingId)
          this.categories = this.categories.map((c) =>
            c.id === item.id ? { ...c, ...item } : c,
          );
        else this.categories.push(item);
        this.showAdd = false;
        toast("分类已保存");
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
  margin: 7px 2px 22px;
  flex-shrink: 0;
}
.category-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px 20px;
  padding: 4px 6px 25px;
}
.category-item {
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 9px;
  cursor: pointer;
  font-size: 12px;
  color: #4e463b;
  min-width: 0;
}
.category-item > text {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
}
.food-tile image {
  width: 83%;
  height: 83%;
}
.category-actions {
  flex-shrink: 0;
  padding: 15px 4px 8px;
  border-top: 1px solid #eee7d8;
  background: #fffaf0;
}
.delete-toggle {
  margin-top: 10px;
  color: #c97869;
  border-color: #eddbd1;
}
.delete-toggle.editing {
  color: #756041;
}
.category-tip {
  display: block;
  text-align: center;
  color: #b7ad9c;
  font-size: 10px;
  margin-top: 11px;
}
.delete-badge,
.edit-badge {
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
.edit-badge {
  background: #f2cc62;
  color: #7b6229;
  font-size: 13px;
}
.category-sheet {
  padding: 0;
  display: flex;
  flex-direction: column;
  height: 80vh;
  max-height: 720px;
  overflow: hidden;
}
.category-sheet .sheet-heading {
  margin: 0;
  padding: 20px 24px 12px;
  flex-shrink: 0;
}
.category-editor {
  padding: 12px 24px 20px;
}
.selected-icon {
  display: flex;
  align-items: center;
  gap: 13px;
  margin: 20px 0;
}
.selected-icon .food-tile {
  width: 55px;
  height: 55px;
  flex-shrink: 0;
}
.selected-icon > view > text {
  display: block;
  font-size: 12px;
  line-height: 1.7;
}
.selected-icon .muted {
  font-size: 10px;
}
.icon-options {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.icon-option {
  position: relative;
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 5px;
  border: 2px solid transparent;
  background: #f6f2e9;
  border-radius: 13px;
  padding: 8px 2px;
  cursor: pointer;
}
.icon-option image {
  width: 40px;
  height: 40px;
}
.icon-option text {
  font-size: 9px;
  color: #8d806b;
}
.icon-option.chosen {
  border-color: #e7bc3c;
  background: #fff2bd;
}
.icon-check {
  position: absolute;
  right: 2px;
  top: 2px;
}
.category-save {
  padding: 15px 24px calc(18px + env(safe-area-inset-bottom));
  border-top: 1px solid #eee7d8;
  flex-shrink: 0;
}
</style>
