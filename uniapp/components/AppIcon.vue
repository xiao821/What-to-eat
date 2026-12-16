<template>
  <image
    class="app-icon"
    :src="'/static/icons/' + name + '.svg'"
    mode="aspectFit"
    :style="{ width: size + 'px', height: size + 'px' }"
  />
</template>
<script>
export default {
  props: {
    name: { type: String, default: "home" },
    size: { type: Number, default: 22 },
  },
};
</script>
<style scoped>
.app-icon {
  display: block;
  flex-shrink: 0;
}
</style>
