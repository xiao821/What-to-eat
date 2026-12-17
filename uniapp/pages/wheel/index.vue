<template>
  <view class="screen with-nav fixed-screen wheel-screen">
    <view class="page-header">
      <button class="icon-btn" aria-label="返回记录" @click="home">
        <AppIcon name="back" />
      </button>
      <text class="header-title">今天吃什么</text>
      <button
        class="icon-btn"
        aria-label="管理转盘"
        @click="showManager = true"
      >
        <AppIcon name="settings" />
      </button>
    </view>
    <view class="wheel-content">
      <view v-if="error" class="error-box" @click="load">
        {{ error }} · 点击重试
      </view>
      <view class="wheel-stage">
        <view class="wheel-frame">
          <image
            class="wheel-pointer"
            src="/static/icons/wheel-pointer.svg"
            mode="aspectFit"
          />
          <view class="wheel-ring">
            <view
              :class="['wheel-disc', { spinning }]"
              :style="{ transform: 'rotate(' + rotation + 'deg)' }"
            >
              <image
                class="wheel-background"
                :src="wheelBackground(segments)"
              />
              <view
                v-for="(s, i) in segments"
                :key="s.id || i"
                class="segment-icon"
                :style="segmentPosition(s)"
              >
                <image :src="foodSrc(s.name)" mode="aspectFit" />
              </view>
            </view>
          </view>
          <button
            class="wheel-center"
            :disabled="spinning || loading"
            aria-label="开始转盘"
            @click="spin"
          >
            <text>★</text>
          </button>
        </view>
      </view>
      <view class="result-card">
        <template v-if="chosen">
          <image :src="foodSrc(chosen.name)" mode="aspectFit" />
          <view>
            <text class="result-caption">就决定是你啦</text>
            <text class="result-name">
              {{ chosen.name }}
              <text class="result-spark">✦</text>
            </text>
          </view>
        </template>
        <template v-else>
          <image src="/static/food/hotpot.svg" />
          <view>
            <text class="result-caption">今天的好味道</text>
            <text class="result-name">
              {{ items.length ? "转一下，马上揭晓" : "添加你想吃的" }}
            </text>
          </view>
        </template>
      </view>
    </view>
    <view class="wheel-actions">
      <button
        class="yellow-button spin-button"
        :disabled="spinning || loading"
        @click="items.length ? spin() : (showManager = true)"
      >
        {{
          loading
            ? "正在准备…"
            : spinning
              ? "好运转动中…"
              : chosen
                ? "再来一次"
                : items.length
                  ? "开始转盘"
                  : "添加转盘选项"
        }}
      </button>
      <button class="ai-entry" @click="openAiRecommend">
        <text class="ai-entry-icon">✦</text>
        <text>聊聊今晚吃什么</text>
        <text class="ai-entry-arrow">›</text>
      </button>
      <button class="manage-link" @click="showManager = true">
        自定义转盘 · {{ items.length }} 个选项
      </button>
    </view>
    <BottomNav active="wheel" />
    <view v-if="showManager" class="sheet-shade" @click.self="closeManager">
      <view class="sheet manager-sheet">
        <view class="sheet-heading">
          <text>我的转盘</text>
          <button class="icon-btn" aria-label="关闭" @click="closeManager">
            <AppIcon name="close" />
          </button>
        </view>
        <view class="wheel-picker">
          <picker
            :range="wheels.map((w) => w.name)"
            :value="
              Math.max(
                0,
                wheels.findIndex((w) => w.id === wheel?.id),
              )
            "
            @change="changeWheel"
          >
            <view>
              {{ wheel?.name || "想吃什么" }}
              <text>⌄</text>
            </view>
          </picker>
          <button @click="showNewWheel = !showNewWheel">新建转盘</button>
        </view>
        <view v-if="showNewWheel" class="add-item-row">
          <input
            v-model="wheelName"
            class="soft-input"
            placeholder="转盘名称"
            maxlength="60"
          />
          <button
            class="yellow-button"
            :disabled="saving || !wheelName.trim() || spinning"
            @click="createWheel"
          >
            新建
          </button>
        </view>
        <view class="add-item-row">
          <input
            v-model="itemName"
            class="soft-input"
            placeholder="比如：火锅、奶茶、寿司"
            maxlength="80"
            @confirm="addItem"
          />
          <button
            class="yellow-button"
            :disabled="saving || !itemName.trim() || spinning"
            @click="addItem"
          >
            添加
          </button>
        </view>
        <scroll-view scroll-y class="page-scroll" :show-scrollbar="false">
          <view v-if="!items.length" class="empty-state manager-empty">
            添加几个选项，开始今天的选择吧。
          </view>
          <view v-for="item in items" :key="item.id" class="wheel-item-row">
            <image :src="foodSrc(item.name)" />
            <text>{{ item.name }}</text>
            <text v-if="item.weight > 1" class="muted">
              权重 {{ item.weight }}
            </text>
            <button
              class="icon-btn"
              :disabled="spinning || saving"
              aria-label="删除选项"
              @click="removeItem(item)"
            >
              <AppIcon name="close" :size="16" />
            </button>
          </view>
        </scroll-view>
        <text class="manager-note">
          {{
            spinning ? "转盘停止后即可修改选项" : "每个选项都值得一次美味的机会"
          }}
        </text>
      </view>
    </view>
  </view>
</template>
<script>
import AppIcon from "../../components/AppIcon.vue";
import BottomNav from "../../components/BottomNav.vue";
import { request } from "../../lib/api";
import { guardAuth, toast } from "../../lib/common";
import { foodSrc } from "../../lib/visuals";
import {
  wheelSegments,
  pickSegment,
  targetRotation,
  wheelBackground,
} from "../../lib/wheel";
const placeholders = ["火锅", "汉堡", "奶茶", "披萨", "米饭", "寿司"].map(
  (name) => ({ name, weight: 1 }),
);
export default {
  components: { AppIcon, BottomNav },
  data() {
    return {
      wheels: [],
      wheel: null,
      items: [],
      chosen: null,
      loading: true,
      spinning: false,
      error: "",
      rotation: 0,
      showManager: false,
      itemName: "",
      saving: false,
      showNewWheel: false,
      wheelName: "",
    };
  },
  computed: {
    segments() {
      return wheelSegments(this.items.length ? this.items : placeholders);
    },
  },
  onLoad() {
    if (guardAuth()) this.load();
  },
  onUnload() {
    clearTimeout(this.spinStartTimer);
    clearTimeout(this.spinTimer);
  },
  methods: {
    foodSrc,
    wheelBackground,
    home() {
      uni.reLaunch({ url: "/pages/records/index" });
    },
    openAiRecommend() {
      const url = "/pages/recommend/index";
      uni.navigateTo({
        url,
        fail: (error) => {
          console.warn("Could not open AI recommendation page", error);
          uni.reLaunch({
            url,
            fail: () => toast("请重新编译安装包含 AI 推荐页的 App"),
          });
        },
      });
    },
    closeManager() {
      this.showManager = false;
    },
    segmentPosition(s) {
      const angle = (s.center * Math.PI) / 180;
      return {
        left: `${50 + 32 * Math.sin(angle)}%`,
        top: `${50 - 32 * Math.cos(angle)}%`,
      };
    },
    async load() {
      this.loading = true;
      this.error = "";
      try {
        this.wheels = await request("/wheels");
        if (!this.wheels.length) {
          const w = await request("/wheels", {
            method: "POST",
            data: { name: "想吃什么" },
          });
          this.wheels = [w];
        }
        this.wheel = this.wheels[0];
        this.items = this.wheel.items || [];
      } catch (e) {
        this.error = e.message;
      } finally {
        this.loading = false;
      }
    },
    spin() {
      if (this.spinning || !this.items.length) return;
      const selected = pickSegment(this.segments);
      this.spinning = true;
      this.chosen = null;
      const nextRotation = targetRotation(this.rotation, selected.center);
      // App WebView may coalesce the class and transform updates from one tick,
      // which skips the transition. Commit the transition class first.
      this.$nextTick(() => {
        this.spinStartTimer = setTimeout(() => {
          if (!this.spinning) return;
          this.rotation = nextRotation;
          this.spinTimer = setTimeout(() => {
            this.chosen = selected;
            this.spinning = false;
          }, 3850);
        }, 50);
      });
    },
    changeWheel(e) {
      if (this.spinning) return;
      this.wheel = this.wheels[Number(e.detail.value)];
      this.items = this.wheel.items || [];
      this.rotation = 0;
      this.chosen = null;
    },
    async createWheel() {
      if (this.spinning || this.saving || !this.wheelName.trim()) return;
      this.saving = true;
      try {
        const w = await request("/wheels", {
          method: "POST",
          data: { name: this.wheelName.trim() },
        });
        this.wheels.push(w);
        this.wheel = w;
        this.items = w.items || [];
        this.wheelName = "";
        this.showNewWheel = false;
        this.rotation = 0;
        this.chosen = null;
      } catch (e) {
        toast(e.message);
      } finally {
        this.saving = false;
      }
    },
    async addItem() {
      if (this.spinning || this.saving || !this.itemName.trim() || !this.wheel)
        return;
      this.saving = true;
      try {
        const item = await request(`/wheels/${this.wheel.id}/items`, {
          method: "POST",
          data: { name: this.itemName.trim(), weight: 1 },
        });
        this.items.push(item);
        this.wheel.items = this.items;
        this.itemName = "";
        this.chosen = null;
        this.rotation = 0;
      } catch (e) {
        toast(e.message);
      } finally {
        this.saving = false;
      }
    },
    removeItem(item) {
      if (this.spinning) return;
      uni.showModal({
        title: "删除选项",
        content: `从转盘移除“${item.name}”？`,
        confirmColor: "#b56b58",
        success: async (r) => {
          if (!r.confirm) return;
          try {
            await request(`/wheel-items/${item.id}`, { method: "DELETE" });
            this.items = this.items.filter((i) => i.id !== item.id);
            this.wheel.items = this.items;
            this.chosen = null;
            this.rotation = 0;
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
.wheel-screen {
  background: linear-gradient(155deg, #fffdeb, #fff8e7);
  padding-left: 24px;
  padding-right: 24px;
}
.wheel-screen .page-header {
  margin-bottom: clamp(4px, 1.4dvh, 12px);
}
.wheel-content {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.wheel-heading {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  font-size: 28px;
  font-weight: 800;
  letter-spacing: 1px;
  margin-top: 0;
  flex-shrink: 0;
}
.sunburst {
  font-size: 24px;
  color: #f3c63f;
  transform: rotate(-20deg);
}
.right {
  transform: rotate(20deg);
}
.wheel-hint {
  display: block;
  text-align: center;
  color: #b4a77f;
  font-size: 10px;
  margin: 5px 0 clamp(8px, 2dvh, 16px);
  letter-spacing: 1px;
  flex-shrink: 0;
}
.wheel-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-bottom: clamp(16px, 3dvh, 28px);
}
.wheel-frame {
  position: relative;
  width: min(100%, 36dvh, 345px);
  max-width: 345px;
  aspect-ratio: 1;
  flex-shrink: 0;
}
.wheel-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px solid #cd9d73;
  box-shadow:
    inset 0 0 0 3px #fffdf7,
    0 6px 0 #d9b48d3b,
    0 12px 30px #aa87431a;
  background: #fffbee;
  padding: 5px;
}
.wheel-disc {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  overflow: hidden;
}
.wheel-disc.spinning {
  transition: transform 3.8s cubic-bezier(0.15, 0.7, 0.12, 1);
}
.wheel-background {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.segment-icon {
  position: absolute;
  width: 19%;
  height: 23%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  justify-content: center;
}
.segment-icon image {
  width: 100%;
  height: 100%;
}
.wheel-pointer {
  position: absolute;
  top: -16px;
  left: 50%;
  z-index: 3;
  width: 30px;
  height: 40px;
  transform: translateX(-50%);
  pointer-events: none;
}
.wheel-center {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 25%;
  height: 25%;
  border-radius: 50%;
  background: #ffd14d;
  border: 5px solid #fff5cf;
  box-shadow: 0 2px 8px #b7935b30;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  line-height: 1;
}
.wheel-center text {
  font-size: 37px;
  color: #fff9de;
}
.result-card {
  margin: 10px auto clamp(8px, 1.5dvh, 14px);
  max-width: 300px;
  min-height: 83px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 17px;
  background: #f9ebce;
  border-radius: 20px;
  padding: 8px 14px;
  flex-shrink: 0;
}
.result-card image {
  width: 68px;
  height: 65px;
}
.result-caption {
  display: block;
  font-size: 10px;
  color: #b39c6c;
  letter-spacing: 1px;
  margin-bottom: 5px;
}
.result-name {
  font-size: 21px;
  font-weight: 700;
}
.result-spark {
  font-size: 18px;
  margin-left: 7px;
  color: #dfb741;
}
.spin-button {
  border-radius: 16px;
  height: 49px;
  line-height: 49px;
  max-width: 310px;
  margin: auto;
}
.manage-link {
  background: transparent;
  color: #b2a17e;
  font-size: 11px;
  border: 0;
  margin-top: 12px;
  line-height: 30px;
}
.wheel-picker {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 16px;
  gap: 10px;
}
.wheel-picker picker {
  flex: 1;
  padding: 10px;
  background: #f6f0df;
  border-radius: 10px;
  font-size: 13px;
}
.wheel-picker picker view {
  display: flex;
  justify-content: space-between;
}
.wheel-picker button {
  margin: 0;
  font-size: 11px;
  background: transparent;
  color: #9d7b39;
  padding: 0 5px;
}
.add-item-row {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
}
.add-item-row input {
  min-width: 0;
  flex: 1;
}
.add-item-row .yellow-button {
  width: 70px;
  flex-shrink: 0;
  padding: 0;
}
.wheel-item-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 0;
  border-bottom: 1px solid #f0e9da;
  font-size: 14px;
}
.wheel-item-row image {
  width: 39px;
  height: 39px;
}
.wheel-item-row > text:first-of-type {
  flex: 1;
}
.manager-note {
  display: block;
  text-align: center;
  font-size: 10px;
  color: #b8aa8f;
  margin-top: 20px;
}
.manager-empty {
  padding: 20px 0;
}
.manager-sheet {
  display: flex;
  flex-direction: column;
  height: 80vh;
  overflow: hidden;
}
.manager-sheet > .sheet-heading,
.manager-sheet > .wheel-picker,
.manager-sheet > .add-item-row,
.manager-sheet > .manager-note {
  flex-shrink: 0;
}
@media (max-width: 360px) {
  .result-name {
    font-size: 16px;
  }
  .result-card {
    gap: 10px;
  }
  .wheel-heading {
    font-size: 25px;
  }
  .wheel-hint {
    font-size: 9px;
  }
}
.wheel-actions {
  flex-shrink: 0;
  padding: 14px 0 5px;
  border-top: 1px solid #f0e5cc;
  background: #fff9e9;
}
.wheel-actions .manage-link {
  margin: 5px 0 0;
  line-height: 26px;
}
.ai-entry {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 42px;
  margin: 10px 0 0;
  padding: 0 14px;
  border: 1px solid #eadbb9;
  border-radius: 14px;
  background: #fffdf6;
  color: #786344;
  font-size: 13px;
  font-weight: 600;
}
.ai-entry-icon {
  color: #d6a928;
  font-size: 17px;
}
.ai-entry-arrow {
  margin-left: 2px;
  color: #b3a17d;
  font-size: 20px;
}
.wheel-screen .wheel-actions {
  padding-top: 8px;
}
</style>
