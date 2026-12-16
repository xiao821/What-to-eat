<template>
  <view class="bottom-nav">
    <view
      v-for="item in items"
      :key="item.page"
      :class="[
        'bottom-item',
        { selected: active === item.page, create: item.page === 'record-add' },
      ]"
      @click="go(item.page)"
    >
      <view
        :class="{
          'nav-icon-wrap': true,
          'yellow-disc': item.page === 'record-add',
        }"
        ><AppIcon
          :name="item.icon"
          :size="item.page === 'record-add' ? 25 : 22"
      /></view>
      <text v-if="item.page !== 'record-add'">{{ item.label }}</text>
    </view>
  </view>
</template>
<script>
import AppIcon from "./AppIcon.vue";
export default {
  components: { AppIcon },
  props: { active: String },
  data() {
    return {
      items: [
        { page: "records", icon: "home", label: "记录" },
        { page: "categories", icon: "grid", label: "分类" },
        { page: "record-add", icon: "plus" },
        { page: "wheel", icon: "wheel", label: "转盘" },
        { page: "profile", icon: "user", label: "我的" },
      ],
    };
  },
  methods: {
    go(page) {
      if (page === this.active) return;
      if (page === "record-add")
        uni.navigateTo({ url: "/pages/record-add/index" });
      else uni.reLaunch({ url: `/pages/${page}/index` });
    },
  },
};
</script>
<style scoped>
.bottom-nav {
  position: fixed;
  z-index: 20;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 480px;
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding: 10px 14px calc(12px + env(safe-area-inset-bottom));
  background: #fffdf6f5;
  border-top: 1px solid #ede8dc;
  backdrop-filter: blur(12px);
}
.bottom-item {
  display: flex;
  flex: 1;
  align-items: center;
  flex-direction: column;
  gap: 4px;
  font-size: 10px;
  color: #979087;
  cursor: pointer;
}
.nav-icon-wrap {
  height: 25px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.selected {
  color: #98720c;
}
.selected .nav-icon-wrap {
  background: #fff0ab;
  border-radius: 8px;
  width: 30px;
}
.yellow-disc {
  width: 49px;
  height: 49px;
  margin-top: -13px;
  border-radius: 50%;
  background: #ffd43c;
  box-shadow: 0 4px 12px #e8bd3630;
}
.create {
  margin-bottom: 0;
}
</style>
