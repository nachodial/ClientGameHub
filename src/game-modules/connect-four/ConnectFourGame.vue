<script setup lang="ts">
  import { computed } from 'vue'
  import { winningCells } from './winningCells'
  import { MatchEndReason, MatchStatus } from '@/features/matches/types'
  import { Grid2x2 } from '@lucide/vue'
  import { z } from 'zod'
  import ConnectFourBoard from './components/ConnectFourBoard.vue'
  import type { GameInput } from '../contracts'
  const props = defineProps<{ input: GameInput }>()
  const schema = z.object({
    boardState: z.array(z.array(z.literal([0, 1, 2])).length(7)).length(6),
    turn: z.literal([1, 2]),
  })
  const board = computed(() => schema.safeParse(props.input.snapshot.state))
  const finished = computed(
    () =>
      props.input.snapshot.status === MatchStatus.Finished ||
      props.input.snapshot.status === MatchStatus.Canceled,
  )
  const dark = computed(() =>
    props.input.configurations.some((c) => c.name === 'board-theme' && c.optionName === 'dark'),
  )
  const winning = computed(() =>
    winningCells(
      board.value.success ? board.value.data.boardState : [],
      props.input.snapshot.result?.reason === MatchEndReason.Win
        ? props.input.snapshot.result.winnerSeats[0]
        : undefined,
    ),
  )
  const errors: Record<string, string> = {
    'connect-four.column_full': 'Esa columna está llena. Elegí otra.',
    'connect-four.not_your_turn': 'Esperá tu turno.',
    'connect-four.invalid_column': 'Elegí una columna del tablero.',
  }
  function choose(column: number) {
    const { input } = props
    if (input.enabled && board.value.success && board.value.data.boardState[0]?.[column] === 0)
      input.send('PlacePiece', { column }, input.snapshot.revision)
  }
</script>
<template>
  <section class="table-room" :class="{ darkboard: dark }">
    <header class="room-title">
      <Grid2x2 aria-hidden="true" />
      <h1>4 en línea</h1>
    </header>
    <div class="table-layout">
      <div class="play-area">
        <slot
          name="status"
          :hint="
            input.seat === 1
              ? 'Elegí una columna para soltar tu ficha roja.'
              : 'Elegí una columna para soltar tu ficha amarilla.'
          "
        />
        <section v-if="board.success" :aria-labelledby="finished ? 'final-board-title' : undefined">
          <h2 v-if="finished" id="final-board-title" class="mb-2">Tablero final</h2>
          <ConnectFourBoard
            :rows="board.data.boardState"
            :enabled="input.enabled"
            :winning="winning"
            :read-only="finished"
            @choose="choose"
          />
        </section>
        <p v-else role="alert">No pudimos leer el tablero. Volvé a cargar la partida.</p>
        <p v-if="input.rejection" role="alert">
          {{ errors[input.rejection] ?? 'No se pudo realizar la jugada.' }}
        </p>
      </div>
      <aside class="table-side">
        <section aria-label="Jugadores" class="roster">
          <h2>Jugadores</h2>
          <div v-for="p in input.participants" :key="p.id" class="player">
            <span class="token" :class="{ yellow: p.seat === 2 }" aria-hidden="true">{{
              p.seat === 1 ? '●' : '◆'
            }}</span>
            <div class="min-w-0">
              <p class="font-bold break-words">{{ p.nickname }}</p>
              <p class="text-sm text-muted-foreground">
                {{ p.seat === 1 ? 'Ficha roja' : 'Ficha amarilla'
                }}{{ p.seat === input.seat ? ' · Vos' : '' }}
              </p>
            </div>
          </div>
        </section>
        <slot />
      </aside>
    </div>
  </section>
</template>
<style scoped>
  .table-room {
    max-width: 60rem;
    margin: auto;
  }
  .room-title {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    margin-bottom: 1rem;
  }
  .room-title svg {
    height: 2.45rem;
    width: 2.45rem;
    padding: 0.55rem;
    background: var(--accent);
    color: var(--accent-foreground);
    border-radius: 0.75rem;
  }
  h1 {
    font-size: clamp(1.8rem, 4vw, 2.7rem);
    line-height: 1.1;
    font-weight: 800;
    letter-spacing: -0.04em;
  }
  .table-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(13rem, 17rem);
    gap: clamp(1rem, 3vw, 2.5rem);
    align-items: start;
  }
  .play-area,
  .table-side {
    display: grid;
    min-width: 0;
    gap: 1rem;
  }
  .roster {
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 1rem;
    padding: 1rem;
  }
  h2 {
    font-weight: 700;
    font-size: 1rem;
  }
  .player {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    padding: 0.9rem 0;
    border-bottom: 1px solid var(--border);
  }
  .player:last-child {
    border: 0;
    padding-bottom: 0;
  }
  .token {
    flex: none;
    display: grid;
    place-items: center;
    width: 2.3rem;
    aspect-ratio: 1;
    border-radius: 50%;
    background: #ff8777;
    color: #752e27;
    border: 3px solid #ffb4a7;
  }
  .yellow {
    background: #ffd46c;
    color: #805720;
    border-color: #ffe7a8;
  }
  .darkboard {
    --board-color: #353e52;
  }
  @media (min-width: 701px) {
    .table-room {
      max-width: min(60rem, calc(100svh + 5.5rem));
    }
  }
  @media (max-width: 700px) {
    .table-layout {
      grid-template-columns: 1fr;
    }
    .roster {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
    }
    .roster h2 {
      grid-column: 1/-1;
    }
    .player,
    .player:last-child {
      padding: 0.35rem 0;
      border: 0;
    }
    .player {
      min-width: 0;
    }
    .token {
      width: 1.8rem;
    }
  }
</style>
