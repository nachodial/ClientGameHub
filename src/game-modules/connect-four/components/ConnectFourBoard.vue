<script setup lang="ts">
import { ref, watch } from 'vue'
import { ChevronDown } from '@lucide/vue'
const props = defineProps<{ rows: number[][]; enabled: boolean; winning: Set<number>; readOnly?: boolean }>()
const last = ref(-1)
watch(
  () => props.rows,
  (rows, previous) => {
    const changed: number[] = []
    for (const [y, row] of rows.entries())
      for (const [x, cell] of row.entries()) {
        if (cell !== previous[y]?.[x]) changed.push(y * 7 + x)
      }
    if (changed.length) last.value = changed.length === 1 ? changed[0]! : -1
  },
)
defineEmits<{ choose: [column: number] }>()
</script>
<template>
  <div class="board" :aria-hidden="readOnly ? true : undefined">
    <component :is="readOnly ? 'div' : 'button'" v-for="col in 7" :key="col" class="column"
      v-bind="readOnly ? {} : { type: 'button', 'aria-label': 'Soltar ficha en columna ' + col, disabled: !enabled || rows[0]?.[col - 1] !== 0 }"
      @click="!readOnly && $emit('choose', col - 1)">
      <span class="column-label">{{ col }}
        <ChevronDown aria-hidden="true" :size="12" />
      </span><span v-for="(row, i) in rows" :key="i" class="cell" :data-piece="row[col - 1]"
        :class="{ win: winning.has(i * 7 + col - 1), latest: !readOnly && last === i * 7 + col - 1 }" aria-hidden="true"><span
          class="disc">{{ ['', '●', '◆'][row[col - 1] ?? 0] }}</span></span>
    </component>
  </div>
  <table class="sr-only" :aria-label="readOnly ? 'Fichas del tablero final' : 'Fichas del tablero'">
    <tbody>
      <tr v-for="(row, i) in rows" :key="i">
        <td v-for="(cell, j) in row" :key="j">{{ ['Vacía', 'Roja', 'Amarilla'][cell] }}</td>
      </tr>
    </tbody>
  </table>
</template>
<style scoped>
.board {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 1%;
  background: var(--board-color, #234c70);
  border: 1px solid #496781;
  border-bottom: 6px solid #172e48;
  border-radius: 1.1rem;
  padding: 1% 2% 2%;
  box-shadow: 0 10px 24px -14px #07192880;
}

.column {
  display: grid;
  gap: clamp(3px, 0.65vw, 8px);
  padding: 2px;
  min-width: 0;
  border-radius: 0.6rem;
  color: #e2edf6;
}

.column-label {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.12rem;
  font-size: 0.8rem;
  font-weight: 700;
  height: 1.6rem;
}

.column-label svg {
  display: none;
}

.column:enabled {
  cursor: pointer;
}

.column:enabled:hover,
.column:focus-visible {
  background: #ffffff24;
}

.column:enabled:hover .column-label svg,
.column:focus-visible .column-label svg {
  display: block;
}

.column:focus-visible {
  outline: 3px solid #ffdc87;
  outline-offset: 1px;
}

.cell {
  display: grid;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #122c45;
  box-shadow: inset 0 3px 5px #06172a90;
  overflow: hidden;
  padding: 4%;
}

.disc {
  display: grid;
  place-items: center;
  border-radius: 50%;
  font-size: clamp(0.55rem, 1.1vw, 1rem);
}

[data-piece='1'] .disc {
  background: #ff8777;
  color: #8c352d;
  border: 3px solid #ffb4a7;
}

[data-piece='2'] .disc {
  background: #ffd46c;
  color: #89601d;
  border: 3px solid #ffe7a8;
}

.latest .disc {
  outline: 1px dashed currentColor;
  outline-offset: -6px;
}

.win .disc {
  outline: 3px solid #fff;
  outline-offset: -4px;
  box-shadow: 0 0 0 2px #fff;
}

@media (prefers-reduced-motion: no-preference) {
  .latest .disc {
    animation: land 0.25s ease-out;
  }

  .win .disc {
    animation: celebrate 0.65s ease-out 2;
  }

  @keyframes land {
    from {
      transform: translateY(-80%);
    }

    to {
      transform: translateY(0);
    }
  }

  @keyframes celebrate {
    50% {
      transform: scale(0.85);
    }
  }
}
</style>
