<template>
  <view class="screen fixed-screen recommend-screen">
    <view class="page-header">
      <button class="icon-btn" aria-label="返回" @click="back">
        <AppIcon name="back" />
      </button>
      <text class="header-title">今晚吃什么</text>
      <view class="header-spacer"></view>
    </view>

    <view class="intro-card">
      <view class="intro-spark">✦</view>
      <view>
        <text class="intro-title">说说你现在想吃什么</text>
        <text class="intro-copy">预算、口味、想避开的东西，都可以告诉我</text>
      </view>
    </view>

    <scroll-view
      class="chat-scroll"
      scroll-y
      :scroll-into-view="scrollTarget"
      :show-scrollbar="false"
    >
      <view class="preview-note">
        <text class="preview-dot"></text>
        AI 会结合你的条件、转盘选项和少量历史评价
      </view>

      <view v-for="(message, index) in messages" :key="index">
        <view :class="['message-row', message.role]">
          <view v-if="message.role === 'assistant'" class="avatar">✦</view>
          <view class="message-body">
            <view class="bubble">{{ message.text }}</view>
            <view v-if="message.recommendations" class="recommendations">
              <view
                v-for="item in message.recommendations"
                :key="item.name"
                class="recommend-card"
              >
                <view class="recommend-top">
                  <view class="food-mark">{{ item.emoji }}</view>
                  <view class="recommend-copy">
                    <text class="recommend-name">{{ item.name }}</text>
                    <text class="recommend-reason">{{ item.reason }}</text>
                  </view>
                  <text class="recommend-number">{{ item.number }}</text>
                </view>
                <view class="recommend-bottom">
                  <text class="source-label">{{ item.source }}</text>
                  <button class="choose-button" @click="choose(item)">
                    就选它
                  </button>
                </view>
              </view>
              <button class="refresh-button" @click="refresh">
                <text>↻ 换一批</text>
              </button>
            </view>
          </view>
        </view>
      </view>
      <view v-if="loading" class="thinking-row">
        <view class="avatar">✦</view>
        <view class="thinking-bubble">正在想几个合适的选择…</view>
      </view>
      <view :id="bottomAnchor" class="chat-bottom"></view>
    </scroll-view>

    <view class="composer-area">
      <view v-if="showChips" class="quick-chips">
        <button
          v-for="chip in chips"
          :key="chip"
          :class="['quick-chip', { active: draft.includes(chip) }]"
          @click="toggleChip(chip)"
        >
          {{ chip }}
        </button>
      </view>
      <view class="composer">
        <input
          v-model="draft"
          placeholder="比如：想吃热的，40 元以内，不要汉堡"
          confirm-type="send"
          maxlength="240"
          :disabled="loading"
          @confirm="send"
        />
        <button class="send-button" :disabled="!draft.trim() || loading" @click="send">
          ↑
        </button>
      </view>
      <text class="privacy-hint">选择结果不会自动记入饮食记录</text>
    </view>
  </view>
</template>

<script>
import AppIcon from "../../components/AppIcon.vue";
import { request } from "../../lib/api";
import { guardAuth } from "../../lib/common";

export default {
  components: { AppIcon },
  onLoad() {
    guardAuth();
  },
  data() {
    return {
      draft: "",
      showChips: true,
      scrollTarget: "chat-bottom-0",
      scrollSequence: 0,
      bottomAnchor: "chat-bottom-0",
      loading: false,
      chips: ["热乎一点", "40 元以内", "清淡些", "不要快餐"],
      messages: [
        {
          role: "assistant",
          text: "好呀，告诉我今晚的预算、口味，或者有什么不想吃的。我会先帮你缩小范围。",
        },
      ],
    };
  },
  methods: {
    back() {
      uni.navigateBack();
    },
    toggleChip(chip) {
      const parts = this.draft
        .split(/[，,、]/)
        .map((part) => part.trim())
        .filter(Boolean);
      const exists = parts.includes(chip);
      this.draft = exists
        ? parts.filter((part) => part !== chip).join("，")
        : [...parts, chip].join("，");
    },
    async send() {
      const text = this.draft.trim();
      if (!text || this.loading) return;
      this.messages.push({ role: "user", text });
      this.draft = "";
      this.showChips = false;
      this.loading = true;
      this.scrollToBottom();
      const history = this.messages.slice(-10).map((message) => ({
        role: message.role,
        content: message.role === "assistant" && message.recommendations?.length
          ? `${message.text}\n已推荐：${message.recommendations.map((item) => item.name).join("、")}`
          : message.text,
      }));
      try {
        const result = await request("/ai/recommend", {
          method: "POST",
          data: { messages: history },
          timeout: 40000,
        });
        this.messages.push({
          role: "assistant",
          text: result.reply,
          recommendations: result.recommendations || [],
        });
      } catch (error) {
        this.messages.push({
          role: "assistant",
          text: `${error.message || "暂时无法获取推荐"} 你可以稍后重试。`,
        });
      } finally {
        this.loading = false;
        this.scrollToBottom();
      }
    },
    refresh() {
      const current = [...this.messages].reverse().find((message) => message.recommendations?.length);
      const excluded = current?.recommendations.map((item) => item.name).join("、");
      this.draft = excluded ? `再换一批，先不要推荐${excluded}` : "再给我换一批";
      this.send();
    },
    choose(item) {
      this.messages.push({
        role: "assistant",
        text: `那今晚就选${item.name}吧！这只是帮你做选择，不会自动新增饮食记录。`,
      });
      this.scrollToBottom();
    },
    scrollToBottom() {
      this.scrollSequence += 1;
      this.bottomAnchor = `chat-bottom-${this.scrollSequence}`;
      this.scrollTarget = this.bottomAnchor;
      this.$nextTick(() => {
        this.scrollTarget = this.bottomAnchor;
      });
    },
  },
};
</script>

<style scoped>
.recommend-screen {
  background: #fffdf6;
  padding: calc(10px + env(safe-area-inset-top)) 18px 0;
}
.recommend-screen .page-header {
  margin-bottom: 10px;
}
.intro-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 15px 16px;
  border: 1px solid #f0e5ca;
  border-radius: 18px;
  background: linear-gradient(120deg, #fff8df, #fffaf0);
  flex-shrink: 0;
}
.intro-spark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  border-radius: 13px;
  background: #ffe89c;
  color: #b38b24;
  font-size: 23px;
}
.intro-title,
.intro-copy {
  display: block;
}
.intro-title {
  font-size: 14px;
  font-weight: 700;
}
.intro-copy {
  margin-top: 5px;
  color: #a39882;
  font-size: 11px;
}
.chat-scroll {
  flex: 1;
  min-height: 0;
  height: 0;
  margin-top: 9px;
}
.preview-note {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 0 12px;
  color: #b0a58f;
  font-size: 10px;
}
.preview-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #d6b75e;
}
.message-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 8px 0 14px;
}
.message-row.user {
  justify-content: flex-end;
}
.thinking-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px 0 14px;
}
.thinking-bubble {
  padding: 10px 13px;
  border-radius: 4px 16px 16px;
  background: #f6f1e6;
  color: #8e8474;
  font-size: 12px;
}
.avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 27px;
  height: 27px;
  flex-shrink: 0;
  margin-top: 2px;
  border-radius: 10px;
  background: #ffedb4;
  color: #b59033;
  font-size: 17px;
}
.message-body {
  max-width: 88%;
  min-width: 0;
}
.user .message-body {
  max-width: 84%;
}
.bubble {
  padding: 11px 13px;
  border-radius: 4px 16px 16px;
  background: #f6f1e6;
  color: #554d40;
  font-size: 13px;
  line-height: 1.65;
  word-break: break-word;
}
.user .bubble {
  border-radius: 16px 4px 16px 16px;
  background: #ffe07a;
  color: #514326;
}
.recommendations {
  margin-top: 9px;
}
.recommend-card {
  padding: 12px 12px 9px;
  margin-bottom: 8px;
  border: 1px solid #efe7d7;
  border-radius: 16px;
  background: #fffefa;
  box-shadow: 0 3px 10px #715b2410;
}
.recommend-top {
  display: flex;
  align-items: center;
  gap: 10px;
}
.food-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 39px;
  height: 39px;
  flex-shrink: 0;
  border-radius: 13px;
  background: #fff4d6;
  font-size: 22px;
}
.recommend-copy {
  flex: 1;
  min-width: 0;
}
.recommend-name,
.recommend-reason {
  display: block;
}
.recommend-name {
  color: #393328;
  font-size: 14px;
  font-weight: 700;
}
.recommend-reason {
  margin-top: 4px;
  color: #8c8375;
  font-size: 11px;
  line-height: 1.5;
}
.recommend-number {
  align-self: flex-start;
  color: #c6b99f;
  font-size: 10px;
}
.recommend-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-top: 8px;
  margin-top: 8px;
  border-top: 1px solid #f3eee4;
}
.source-label {
  color: #b0a58f;
  font-size: 10px;
}
.choose-button {
  width: auto;
  height: 29px;
  margin: 0;
  padding: 0 13px;
  border-radius: 18px;
  background: #ffe17d;
  color: #5a4c2d;
  font-size: 11px;
  line-height: 29px;
  font-weight: 650;
}
.refresh-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 35px;
  margin: 4px 0 0;
  padding: 0;
  border: 1px solid #eee5d4;
  border-radius: 12px;
  background: #fffdf8;
  color: #88795e;
  font-size: 12px;
  line-height: 1;
}
.refresh-button text {
  display: block;
  line-height: 1;
}
.chat-bottom {
  height: 8px;
}
.composer-area {
  flex-shrink: 0;
  padding: 10px 0 calc(12px + env(safe-area-inset-bottom));
  border-top: 1px solid #f0eadf;
  background: #fffdf6;
}
.quick-chips {
  display: flex;
  gap: 7px;
  overflow-x: auto;
  padding: 1px 0 9px;
  white-space: nowrap;
}
.quick-chip {
  flex-shrink: 0;
  width: auto;
  height: 29px;
  margin: 0;
  padding: 0 11px;
  border: 1px solid #eee4d0;
  border-radius: 18px;
  background: #fffaf0;
  color: #8d7d5e;
  font-size: 11px;
  line-height: 27px;
}
.quick-chip.active {
  border-color: #e3c76f;
  background: #fff1bc;
  color: #66552e;
}
.composer {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 5px 6px 5px 14px;
  border: 1px solid #eee5d5;
  border-radius: 25px;
  background: #fff;
  box-shadow: 0 3px 12px #624c1c0b;
}
.composer input {
  flex: 1;
  min-width: 0;
  height: 36px;
  color: #514a3e;
  font-size: 12px;
}
.send-button {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  margin: 0;
  padding: 0;
  border-radius: 50%;
  background: #ffdb68;
  color: #5e4c22;
  font-size: 21px;
  font-weight: 700;
  line-height: 34px;
}
.send-button[disabled] {
  background: #f2eee4;
  color: #bdb5a6;
}
.privacy-hint {
  display: block;
  padding-top: 7px;
  color: #b6ad9e;
  text-align: center;
  font-size: 10px;
}
</style>
