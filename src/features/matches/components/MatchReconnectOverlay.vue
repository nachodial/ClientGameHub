<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useMatchReconnectStore } from '../stores/matchReconnectStore'
import MatchReconnectCard from './MatchReconnectCard.vue'

const route = useRoute()
const reconnect = useMatchReconnectStore()
const visible = computed(() => route.name !== 'MatchWaiting' && route.name !== 'MatchPlay')

watch(() => reconnect.userId, reconnect.discover, { immediate: true })
onMounted(() => window.addEventListener('focus', reconnect.discover))
onUnmounted(() => window.removeEventListener('focus', reconnect.discover))
</script>

<template>
  <Teleport to="body">
    <Transition enter-active-class="motion-safe:transition motion-safe:duration-200"
      enter-from-class="motion-safe:translate-y-2 motion-safe:opacity-0"
      leave-active-class="motion-safe:transition motion-safe:duration-150"
      leave-to-class="motion-safe:translate-y-2 motion-safe:opacity-0">
      <aside v-if="reconnect.matches.length" v-show="visible" :inert="!visible" aria-label="Partidas que podés retomar"
        class="pointer-events-none fixed right-4 bottom-4 z-40 grid max-h-[60dvh] w-80 max-w-[calc(100%-3rem)] gap-2 overflow-y-auto rounded-xl drop-shadow-lg empty:hidden sm:right-5 sm:bottom-5 sm:w-88">
        <MatchReconnectCard v-for="match in reconnect.matches" :key="match.id" :match="match"
          @retire="reconnect.retire(match.id)" />
      </aside>
    </Transition>
  </Teleport>
</template>
