<script setup lang="ts">
  import ThemeMenu from './components/ThemeMenu.vue'
</script>
<template>
  <main class="min-h-dvh bg-background px-3 py-4 text-foreground sm:px-8 sm:py-4">
    <div class="mx-auto flex max-w-[60rem] justify-end"><ThemeMenu /></div>
    <slot />
  </main>
</template>
