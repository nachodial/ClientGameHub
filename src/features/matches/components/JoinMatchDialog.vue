<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { Lock, Users } from '@lucide/vue'
  import { toast } from 'vue-sonner'
  import { matchError } from '../lib/errors'
  import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
  } from '@/shared/ui/components/dialog'
  import { Button } from '@/shared/ui/components/button'
  import { Input } from '@/shared/ui/components/input'
  import { matchesApi } from '../api/matchesApi'
  import { MatchVisibility, ParticipantType, type MatchDto } from '../types'

  const props = defineProps<{
    open: boolean
    match: MatchDto | null
  }>()

  const emit = defineEmits<{
    (e: 'update:open', value: boolean): void
    (e: 'joined', value: MatchDto): void
  }>()

  const password = ref('')
  const joining = ref(false)
  const joinError = ref<string | null>(null)

  const privateMatch = computed(() => props.match?.visibility === MatchVisibility.Private)
  function resetForm() {
    password.value = ''
    joinError.value = null
  }

  async function join() {
    if (!props.match || joining.value) return
    if (privateMatch.value && !password.value.trim()) {
      joinError.value = 'Ingresá la contraseña para entrar.'
      return
    }

    joining.value = true
    joinError.value = null

    try {
      const updated = await matchesApi.join(props.match.id, {
        type: ParticipantType.Player,
        password: privateMatch.value ? password.value : null,
      })
      if (!updated.startErrorCode) toast.success('Te uniste a la partida.')
      emit('joined', updated)
    } catch (caught) {
      const message = matchError(caught)
      joinError.value = message
      toast.error(message)
    } finally {
      joining.value = false
    }
  }

  watch(
    [() => props.open, () => props.match],
    () => {
      if (props.open) resetForm()
    },
    { deep: true, immediate: true },
  )
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Unirse a la partida</DialogTitle>
        <DialogDescription> El juego te asignará un lugar al entrar. </DialogDescription>
      </DialogHeader>

      <form @submit.prevent="join" class="mt-5 space-y-4">
        <div v-if="privateMatch" class="rounded-lg border border-border bg-surface/60 p-3.5">
          <div class="flex items-center gap-2">
            <Lock :size="14" class="shrink-0 text-muted-foreground" aria-hidden="true" />
            <label for="dialog-join-password" class="text-sm font-semibold">Contraseña</label>
          </div>
          <Input
            id="dialog-join-password"
            maxlength="100"
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="Contraseña de la partida"
            class="mt-2 w-full"
            :aria-invalid="!!joinError"
            :disabled="joining"
          />
        </div>

        <div v-if="!privateMatch" class="text-sm text-muted-foreground">
          <Users :size="14" class="shrink-0 mr-1 text-muted-foreground" aria-hidden="true" />
          Partida pública: cualquiera puede unirse sin contraseña.
        </div>

        <p v-if="joinError" role="alert" class="text-sm text-danger">{{ joinError }}</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            :disabled="joining"
            @click="emit('update:open', false)"
          >
            Cancelar
          </Button>
          <Button type="submit" :disabled="joining">
            {{ joining ? 'Uniendo…' : 'Unirse' }}
          </Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
</template>
