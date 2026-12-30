import { createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import DashboardPage from '../pages/DashboardPage.vue'
import { useAuthStore } from '@/features/auth/stores/authStore'
import { gamesApi } from '@/features/games/api/gamesApi'
import type { GameDto } from '@/features/games/types'
import { matchesApi } from '@/features/matches/api/matchesApi'
import {
  MatchStatus,
  MatchVisibility,
  ParticipantType,
  type MatchDto,
} from '@/features/matches/types'

vi.mock('@/features/games/api/gamesApi', () => ({ gamesApi: { index: vi.fn() } }))
vi.mock('@/features/matches/api/matchesApi', () => ({ matchesApi: { index: vi.fn() } }))

const game: GameDto = {
  id: 1,
  name: 'connect-four',
  displayName: '4 en línea',
  slug: '4-en-linea',
  description: 'Alineá cuatro fichas.',
  instructions: '',
  minPlayers: 2,
  maxPlayers: 2,
  maxDuration: null,
  version: 1,
  engineVersion: 1,
  gameModule: 'connect-four',
  hostingMode: 0,
  externalEndpoint: null,
  hidden: false,
  createdAt: '',
  configurations: [],
}

const waiting: MatchDto = {
  id: 1,
  gameId: game.id,
  gameModule: game.gameModule,
  gameVersion: 1,
  engineVersion: 1,
  minPlayers: 2,
  maxPlayers: 2,
  maxDuration: null,
  creatorUserId: 5,
  ownerId: 1,
  revision: 0,
  winnerSeats: [],
  endReason: null,
  isCustomMatch: true,
  status: MatchStatus.Pending,
  visibility: MatchVisibility.Private,
  joinCode: null,
  createdAt: '',
  endedAt: null,
  configurations: [],
  participants: [
    {
      id: 1,
      userId: 5,
      nickname: 'Ana',
      avatar: null,
      seat: 1,
      type: ParticipantType.Player,
      abandonedAt: null,
    },
  ],
}

async function mountHome(userId?: number) {
  vi.mocked(gamesApi.index).mockResolvedValue([game])
  const pinia = createPinia()
  if (userId)
    useAuthStore(pinia).user = {
      id: userId,
      nickname: 'Ana',
      avatar: null,
      email: null,
      roles: ['Guest'],
    }
  const blank = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'Dashboard', component: blank },
      { path: '/games', name: 'Games', component: blank },
      { path: '/games/:gameId', name: 'GameInfo', component: blank },
      { path: '/matches/:matchId', name: 'MatchWaiting', component: blank },
      { path: '/matches/:matchId/play', name: 'MatchPlay', component: blank },
    ],
  })
  await router.push('/')
  const wrapper = mount(DashboardPage, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return wrapper
}

describe('DashboardPage', () => {
  it('muestra el catálogo real y enlaza a las partidas de cada juego', async () => {
    const wrapper = await mountHome()

    expect(wrapper.get('h1').text()).toBe('Tu próxima partida empieza acá')
    expect(wrapper.text()).toContain('4 en línea')
    expect(wrapper.get('a[href="/games/1?tab=matches"]').text()).toBe('Ver partidas')
    expect(wrapper.text()).not.toMatch(/Neon Circuit|Amigos de ejemplo|Actividad de ejemplo/)
  })

  it.each([false, true])(
    'prioriza la partida en juego sobre la espera (%s)',
    async (hasActiveMatch) => {
      vi.mocked(matchesApi.index).mockImplementation(async (query) => {
        const items =
          query?.status === MatchStatus.Pending
            ? [waiting]
            : hasActiveMatch
              ? [{ ...waiting, id: 2, revision: 2, status: MatchStatus.Started }]
              : []
        return { items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1 }
      })

      const wrapper = await mountHome(5)
      expect(wrapper.get('section a').text()).toBe(
        hasActiveMatch ? 'Retomar partida' : 'Ir a la sala de espera',
      )
      expect(wrapper.get('section a').attributes('href')).toBe(
        hasActiveMatch ? '/matches/2/play' : '/matches/1',
      )
    },
  )
})
