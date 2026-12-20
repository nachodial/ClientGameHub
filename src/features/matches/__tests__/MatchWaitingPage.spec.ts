import { useAuthStore } from '@/features/auth/stores/authStore'
import { realtimeClient } from '@/shared/composables/useRealtimeConnection'
import { RealtimeHubClient } from '@/shared/lib/realtime/realtimeHubClient'
import { MatchHubClient } from '@/shared/lib/realtime/matchHubClient'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MatchWaitingPage from '../pages/MatchWaitingPage.vue'
import { matchesApi } from '../api/matchesApi'
import { gamesApi } from '@/features/games/api/gamesApi'
import type { GameDto } from '@/features/games/types'
import type { MatchDto } from '../types'
import { MatchStatus, MatchVisibility, ParticipantType } from '../types'

vi.mock('../api/matchesApi', () => ({
  matchesApi: {
    show: vi.fn<(matchId: number) => Promise<MatchDto>>(),
    leave: vi.fn<(matchId: number) => Promise<MatchDto>>(),
  },
}))
vi.mock('@/features/games/api/gamesApi', () => ({
  gamesApi: {
    show: vi.fn<(gameId: number) => Promise<GameDto>>(),
  },
}))

const mockedShow = vi.mocked(matchesApi.show)
const mockedGameShow = vi.mocked(gamesApi.show)

const game: GameDto = {
  id: 1,
  name: 'connect-four',
  displayName: '4 en línea',
  slug: 'connect-four',
  description: '',
  instructions: '',
  maxDuration: null,
  version: 1,
  engineVersion: 1,
  minPlayers: 2,
  maxPlayers: 4,
  gameModule: 'c4',
  hostingMode: 0,
  externalEndpoint: null,
  hidden: false,
  createdAt: '2026-01-01',
  configurations: [],
}

function makeMatch(participants: number): MatchDto {
  return {
    id: 7,
    gameId: 1,
    gameModule: 'c4',
    gameVersion: 1,
    engineVersion: 1,
    minPlayers: 2,
    maxPlayers: 4,
    maxDuration: null,
    creatorUserId: 200,
    revision: 0,
    endReason: null,
    winnerSeats: [],
    ownerId: participants > 0 ? 100 : null,
    isCustomMatch: true,
    status: MatchStatus.Pending,
    visibility: MatchVisibility.Public,
    joinCode: 'abc123',
    createdAt: '2026-10-20T18:30:00Z',
    endedAt: null,
    participants: Array.from({ length: participants }, (_, index) => ({
      id: 100 + index,
      userId: 200 + index,
      nickname: `Jugador${index}`,
      avatar: null,
      abandonedAt: null,
      seat: index + 1,
      type: ParticipantType.Player,
    })),
    configurations: [],
  }
}

function makeRouter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/matches', name: 'Matches', component: { template: '<div />' } },
      { path: '/matches/:matchId(\\d+)', name: 'MatchWaiting', component: { template: '<div />' } },
      { path: '/games/:gameId(\\d+)', name: 'GameInfo', component: { template: '<div />' } },
      { path: '/games', name: 'Games', component: { template: '<div />' } },
    ],
  })
  return router
}

async function mountPage(userId?: number) {
  const router = makeRouter()
  await router.push('/matches/7')
  await router.isReady()

  const pinia = createPinia()
  if (userId)
    useAuthStore(pinia).user = {
      id: userId,
      nickname: 'Ana',
      avatar: null,
      email: null,
      roles: ['Guest'],
    }
  const wrapper = mount(MatchWaitingPage, {
    global: { plugins: [router, pinia] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

describe('MatchWaitingPage', () => {
  beforeEach(() => {
    mockedShow.mockReset()
    mockedGameShow.mockReset()
    mockedShow.mockResolvedValue(makeMatch(1))
    mockedGameShow.mockResolvedValue(game)
  })

  afterEach(() => {
    realtimeClient.value = null
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('mantiene una sola suscripción al recibir una copia nueva de la misma sala', async () => {
    const client = new RealtimeHubClient({
      hubUrl: 'http://localhost:5045/hubs/realtime',
      accessTokenFactory: () => 'test',
    })
    vi.spyOn(client, 'connect').mockResolvedValue()
    const invoke = vi.spyOn(client, 'invoke').mockResolvedValue(null)
    realtimeClient.value = client

    // HTTP devuelve objetos nuevos. Una referencia fija al final evita un bucle si hay una regresión.
    mockedShow.mockResolvedValueOnce(makeMatch(1)).mockResolvedValueOnce(makeMatch(1))
    const { wrapper } = await mountPage(200)
    try {
      expect(mockedShow).toHaveBeenCalledTimes(2)
      expect(invoke.mock.calls).toEqual([['JoinMatchGroup', 7]])
    } finally {
      wrapper.unmount()
    }
  })

  it('muestra un spinner en el progreso mientras no se alcanza el mínimo', async () => {
    const { wrapper } = await mountPage()

    const progreso = wrapper.text().includes('Progreso para iniciar')
    expect(progreso).toBe(true)

    const spinner = wrapper
      .findAll('svg')
      .find((svg) => svg.classes().includes('motion-safe:animate-spin'))
    expect(spinner).toBeDefined()
    // No hay check aún: falta un jugador para el mínimo de 2.
    const check = wrapper
      .findAll('svg')
      .filter((svg) => svg.classes().some((c) => c.startsWith('lucide-check')))
    expect(check).toHaveLength(0)
    expect(wrapper.text()).toContain('Faltan 1 jugadores para el mínimo.')
  })

  it('reemplaza el spinner por un check cuando se alcanza el mínimo', async () => {
    mockedShow.mockResolvedValue(makeMatch(2))
    const { wrapper } = await mountPage()

    const spinner = wrapper
      .findAll('svg')
      .find((svg) => svg.classes().includes('motion-safe:animate-spin'))
    expect(spinner).toBeUndefined()
    expect(wrapper.text()).toContain('El mínimo de jugadores está completo.')
    // El check del mínimo (además del del enlace de invitación copiado, no visible acá).
    const check = wrapper
      .findAll('svg')
      .filter((svg) => svg.classes().some((c) => c.startsWith('lucide-check')))
    expect(check).toHaveLength(1)
  })

  it('usa los cupos de la sala aunque el catálogo ya no incluya el juego', async () => {
    mockedGameShow.mockRejectedValue(new Error('Oculto'))
    mockedShow.mockResolvedValue({ ...makeMatch(2), maxPlayers: 7 })
    const { wrapper } = await mountPage(200)
    expect(wrapper.text()).toContain('2/7 jugadores')
    expect(wrapper.text()).toContain('Iniciar partida')
    expect(wrapper.text()).toContain('Cancelar partida')
    expect(wrapper.find('input').element.value).toContain('code=abc123')
    wrapper.unmount()
  })

  it('oculta los controles del dueño al resto de los jugadores', async () => {
    mockedShow.mockResolvedValue(makeMatch(2))
    const { wrapper } = await mountPage(201)
    expect(wrapper.text()).not.toContain('Iniciar partida')
    expect(wrapper.text()).not.toContain('Cancelar partida')
    expect(wrapper.find('input').exists()).toBe(false)
    wrapper.unmount()
  })

  it('espera el estado real, descarta revisiones anteriores y cierra la conexión al salir', async () => {
    const proto = MatchHubClient.prototype
    const connect = vi.spyOn(proto, 'connect').mockResolvedValue()
    const disconnect = vi.spyOn(proto, 'disconnect').mockResolvedValue()
    const connection = vi.spyOn(proto, 'onStatusChange')
    const listen = vi.spyOn(proto, 'onStateUpdated')
    const detail = { ...makeMatch(2), status: MatchStatus.Started, revision: 2, joinCode: null }
    mockedShow.mockResolvedValue(detail)
    const { wrapper } = await mountPage(200)
    expect(connect).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('Cargando la partida')
    const update = listen.mock.calls[0]![0]
    const state = {
      status: MatchStatus.Started,
      revision: 3,
      state: {},
      activeSeats: [2],
      result: null,
    }
    update(state)
    update({ ...state, revision: 2, activeSeats: [1] })
    await flushPromises()
    expect(wrapper.text()).not.toContain('Revisión')
    expect(wrapper.text()).toContain('Turno de Jugador1')
    const changeStatus = connection.mock.calls[0]![0]
    changeStatus('reconnecting')
    await flushPromises()
    expect(wrapper.text()).toContain('Reconectando')
    changeStatus('connected')
    await flushPromises()
    expect(wrapper.text()).not.toContain('Turno de Jugador1')
    update(state)
    await flushPromises()
    expect(wrapper.text()).toContain('Turno de Jugador1')
    wrapper.unmount()
    expect(disconnect).toHaveBeenCalledOnce()
  })

  it.each([
    [MatchStatus.Started, 3, 999, false],
    [MatchStatus.Started, 3, 200, false],
    [MatchStatus.Canceled, 0, 200, false],
    [MatchStatus.Canceled, 3, 200, true],
    [MatchStatus.Finished, 3, 200, true],
  ] as const)(
    'acceso al estado %i con revisión %i para el usuario %i',
    async (status, revision, userId, allowed) => {
      const connect = vi.spyOn(MatchHubClient.prototype, 'connect').mockResolvedValue()
      const detail = makeMatch(2)
      detail.participants[0]!.abandonedAt = '2026-10-20T18:32:00Z'
      mockedShow.mockResolvedValue({ ...detail, status, revision })
      const { wrapper } = await mountPage(userId)
      expect(connect).toHaveBeenCalledTimes(allowed ? 1 : 0)
      wrapper.unmount()
    },
  )
})
