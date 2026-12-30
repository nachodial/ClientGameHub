<script setup lang="ts">
  import { computed } from 'vue'
  import { Lock } from '@lucide/vue'
  import { DataTable, type DataTableColumn } from '@/shared/ui/components/data-table'
  import {
    Select,
    SelectContent,
    SelectItem,
    SelectItemText,
    SelectTrigger,
    SelectValue,
  } from '@/shared/ui/components/select'
  import MatchRowAction from './MatchRowAction.vue'
  import type { GameDto } from '@/features/games/types'
  import type { MatchDto } from '../types'
  import {
    capacityLabel,
    formatMatchDate,
    matchStatusLabel,
    matchVisibilityLabel,
    ownerParticipant,
  } from '../lib/presentation'
  import { MatchStatus, MatchVisibility } from '../types'

  const props = defineProps<{
    matches: MatchDto[]
    games: GameDto[]
    hideGameColumn?: boolean
    joiningMatchId: number | null
    currentUserId: number | null
    sort: string
  }>()

  const emit = defineEmits<{
    (e: 'update:sort', value: string): void
    (e: 'join', match: MatchDto): void
  }>()

  const columns: DataTableColumn[] = [
    { id: 'gameId', header: 'Juego', sortKey: 'gameId' },
    { id: 'status', header: 'Estado', sortKey: 'status', defaultDesc: true },
    { id: 'visibility', header: 'Visibilidad' },
    { id: 'players', header: 'Jugadores' },
    { id: 'host', header: 'Anfitrión' },
    { id: 'createdAt', header: 'Creada', sortKey: 'createdAt', defaultDesc: true },
    { id: 'actions', header: 'Acciones', align: 'right' },
  ]
  const visibleColumns = computed(() =>
    props.hideGameColumn ? columns.filter((column) => column.id !== 'gameId') : columns,
  )
  const sortOptions = computed(() => [
    { value: '-createdAt', label: 'Más recientes primero' },
    { value: 'createdAt', label: 'Más antiguas primero' },
    { value: 'status', label: 'En espera primero' },
    { value: '-status', label: 'Canceladas primero' },
    ...(props.hideGameColumn
      ? []
      : [
          { value: 'gameId', label: 'Por juego' },
          { value: '-gameId', label: 'Por juego en orden inverso' },
        ]),
  ])

  const gameById = computed(() => new Map(props.games.map((game) => [game.id, game])))

  function matchRowKey(match: MatchDto): number {
    return match.id
  }

  function gameOf(match: MatchDto): GameDto | undefined {
    return gameById.value.get(match.gameId)
  }

  function ownerName(match: MatchDto): string | null {
    const owner = ownerParticipant(match)
    return owner?.nickname ?? null
  }

  function statusBadgeClass(match: MatchDto): string {
    if (match.status === MatchStatus.Pending) return 'bg-accent text-accent-foreground'
    if (match.status === MatchStatus.Started) return 'bg-primary text-primary-foreground'
    if (match.status === MatchStatus.Canceled) return 'bg-danger-surface text-danger'
    return 'bg-muted text-muted-foreground'
  }
</script>

<template>
  <div class="space-y-3 lg:hidden">
    <div class="flex items-center justify-between gap-3">
      <label for="matches-mobile-sort" class="text-sm font-medium text-muted-foreground"
        >Orden</label
      >
      <Select :model-value="props.sort" @update:model-value="emit('update:sort', String($event))">
        <SelectTrigger
          id="matches-mobile-sort"
          size="sm"
          class="min-w-0"
          aria-label="Ordenar partidas"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem v-for="option in sortOptions" :key="option.value" :value="option.value">
            <SelectItemText>{{ option.label }}</SelectItemText>
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
    <ul
      class="divide-y divide-border rounded-xl border border-border bg-card"
      aria-label="Partidas encontradas"
    >
      <li
        v-for="row in props.matches"
        :key="row.id"
        class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4"
      >
        <div class="min-w-0 flex-1 basis-36 space-y-1.5">
          <p v-if="!props.hideGameColumn" class="wrap-anywhere font-semibold">
            {{ gameOf(row)?.displayName ?? 'Juego sin nombre' }}
          </p>
          <p v-else-if="ownerName(row)" class="wrap-anywhere font-semibold">
            Partida de {{ ownerName(row) }}
          </p>
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span class="rounded-md px-2 py-0.5 font-semibold" :class="statusBadgeClass(row)">
              {{ matchStatusLabel(row.status) }}
            </span>
            <span class="text-muted-foreground">{{ matchVisibilityLabel(row.visibility) }}</span>
          </div>
          <p class="wrap-anywhere text-sm text-muted-foreground">
            <span class="font-medium text-foreground">{{
              capacityLabel(row, row.maxPlayers)
            }}</span>
            <span v-if="!props.hideGameColumn && ownerName(row)"> · {{ ownerName(row) }}</span>
          </p>
          <time :datetime="row.createdAt" class="block text-xs text-muted-foreground">
            {{ formatMatchDate(row.createdAt) }}
          </time>
        </div>
        <MatchRowAction
          :match="row"
          :current-user-id="props.currentUserId"
          :joining-match-id="props.joiningMatchId"
          @join="emit('join', $event)"
        />
      </li>
    </ul>
  </div>

  <DataTable
    class="hidden lg:block"
    :columns="visibleColumns"
    :rows="props.matches"
    :sort="props.sort"
    :row-key="matchRowKey"
    @update:sort="emit('update:sort', $event)"
  >
    <template #gameId="{ row }">
      <span class="text-foreground">{{ gameOf(row)?.displayName ?? 'Juego sin nombre' }}</span>
    </template>

    <template #status="{ row }">
      <span
        class="inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold"
        :class="statusBadgeClass(row)"
      >
        {{ matchStatusLabel(row.status) }}
      </span>
    </template>

    <template #visibility="{ row }">
      <span class="flex items-center gap-1.5">
        <span>{{ matchVisibilityLabel(row.visibility) }}</span>
        <Lock
          v-if="
            row.visibility === MatchVisibility.Private ||
            row.visibility === MatchVisibility.FriendsOnly
          "
          :size="12"
          class="shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </span>
    </template>

    <template #players="{ row }">
      <div class="text-foreground font-semibold">
        {{ capacityLabel(row, row.maxPlayers) }}
      </div>
    </template>

    <!-- @TODO: esto puede ser un href al usuario una vez esté pronta la pantalla -->
    <template #host="{ row }">
      <p class="mt-0.5 text-xs text-muted-foreground">
        <template v-if="ownerName(row)">
          <span class="truncate">{{ ownerName(row) }}</span>
        </template>
      </p>
    </template>

    <template #createdAt="{ row }">
      <span class="text-muted-foreground">{{ formatMatchDate(row.createdAt) }}</span>
    </template>

    <template #actions="{ row }">
      <div class="flex items-center justify-end gap-2">
        <MatchRowAction
          :match="row"
          :current-user-id="props.currentUserId"
          :joining-match-id="props.joiningMatchId"
          @join="emit('join', $event)"
        />
      </div>
    </template>
  </DataTable>
</template>
