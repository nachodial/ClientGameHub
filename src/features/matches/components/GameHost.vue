<script setup lang="ts">
  import { ref, shallowRef, watch, type Component } from 'vue'
  import type { GameInput } from '@/game-modules/contracts'
  import { resolveGame } from '@/game-modules/registry'
  import { Button } from '@/shared/ui/components/button'
  const props = defineProps<{ module?: string; version?: number; input: GameInput | null }>()
  const attempt = ref(0)
  const loadError = ref('')
  const view = shallowRef<Component | null>(null)
  watch(
    [() => props.module, () => props.version, attempt],
    async ([module, version], _, cleanup) => {
      let active = true
      cleanup(() => {
        active = false
      })
      view.value = null
      loadError.value = ''
      if (!module || version === undefined) return
      const load = resolveGame(module, version)
      if (!load) {
        loadError.value = 'Esta versión del juego no está disponible.'
        return
      }
      try {
        const entry = await load()
        if (active) view.value = entry.default
      } catch {
        if (active) loadError.value = 'No pudimos cargar el juego.'
      }
    },
    { immediate: true },
  )
</script>
<template>
  <p v-if="loadError" role="alert">
    {{ loadError }} <Button variant="outline" @click="attempt++">Reintentar</Button>
  </p>
  <component v-if="view && input" :is="view" :input="input"
    ><template #status="{ hint }"><slot name="status" :hint="hint" /></template><slot
  /></component>
  <template v-else><slot name="status" hint="" /><slot /></template>
</template>
