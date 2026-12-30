import { useAuthStore } from '@/features/auth/stores/authStore'
import { realtimeClient } from '@/shared/composables/useRealtimeConnection'
import { RealtimeHubClient } from '@/shared/lib/realtime/realtimeHubClient'
import { MatchHubClient } from '@/shared/lib/realtime/matchHubClient'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MatchPlayPage from '../pages/MatchPlayPage.vue'
import MatchWaitingPage from '../pages/MatchWaitingPage.vue'
import { matchesApi } from '../api/matchesApi'
import { gamesApi } from '@/features/games/api/gamesApi'
import type { GameDto } from '@/features/games/types'
import type { JoinMatchRequest, MatchDto } from '../types'
import { MatchEndReason, MatchStatus, MatchVisibility, ParticipantType } from '../types'

vi.mock('../api/matchesApi', () => ({
  matchesApi: {
    show: vi.fn<(matchId: number) => Promise<MatchDto>>(),
    join: vi.fn<(matchId: number, request: JoinMatchRequest) => Promise<MatchDto>>(),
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
const mockedJoin = vi.mocked(matchesApi.join)
const mockedLeave = vi.mocked(matchesApi.leave)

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
  gameModule: 'connect-four',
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
    gameModule: 'connect-four',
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
      { path: '/matches/:matchId/play', name: 'MatchPlay', component: MatchPlayPage },
      { path: '/matches', name: 'Matches', component: { template: '<div />' } },
      { path: '/matches/:matchId(\\d+)', name: 'MatchWaiting', component: { template: '<div />' } },
      { path: '/games/:gameId(\\d+)', name: 'GameInfo', component: { template: '<div />' } },
      { path: '/games', name: 'Games', component: { template: '<div />' } },
    ],
  })
  return router
}

async function mountPage(userId?: number, play = false) {
  const router = makeRouter()
  await router.push(play ? '/matches/7/play' : '/matches/7')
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
  const wrapper = mount(play ? MatchPlayPage : MatchWaitingPage, {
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
    mockedJoin.mockReset()
    mockedLeave.mockReset()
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
    expect(wrapper.text()).toContain('Falta 1 jugador para iniciar.')
    wrapper.unmount()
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
    wrapper.unmount()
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

  it('permite unirse a una sala pública desde el enlace directo', async () => {
    mockedJoin.mockResolvedValue(makeMatch(2))
    const { wrapper, router } = await mountPage(201)
    try {
      expect(mockedJoin).not.toHaveBeenCalled()
      const unirse = wrapper
        .findAll('header button')
        .find((button) => button.text() === 'Unirse a la partida')
      await unirse!.trigger('click')
      await flushPromises()

      expect(mockedJoin).toHaveBeenCalledWith(7, { type: ParticipantType.Player, password: null })
      expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull()
      expect(router.currentRoute.value.name).toBe('MatchWaiting')
      expect(wrapper.get('header').text()).toContain('Salir de la sala')
      expect(wrapper.get('header').text()).not.toContain('Unirse a la partida')
    } finally {
      wrapper.unmount()
    }
  })

  it('pide la contraseña al intentar entrar a una sala privada desde el enlace directo', async () => {
    mockedShow.mockResolvedValue({ ...makeMatch(1), visibility: MatchVisibility.Private })
    const { wrapper } = await mountPage(201)
    try {
      const unirse = wrapper
        .findAll('header button')
        .find((button) => button.text() === 'Unirse a la partida')
      await unirse!.trigger('click')
      await flushPromises()

      const password = document.querySelector('[data-slot="dialog-content"] input[type="password"]')
      expect(password).not.toBeNull()
      expect(mockedJoin).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it.each([MatchStatus.Pending, MatchStatus.Started, MatchStatus.Finished, MatchStatus.Canceled])(
    'oculta Unirse y Salir a visitantes cuando la partida está completa o fuera de espera (%i)',
    async (status) => {
      mockedShow.mockResolvedValue({ ...makeMatch(2), status, maxPlayers: 2 })
      const { wrapper } = await mountPage(999)
      try {
        expect(wrapper.get('header').text()).not.toMatch(
          /Unirse a la partida|Salir de la sala|Abandonar la partida/,
        )
        if (status === MatchStatus.Pending)
          expect(wrapper.text()).toContain('La partida está completa.')
      } finally {
        wrapper.unmount()
      }
    },
  )

  it('mantiene la salida en el encabezado y permite confirmarla o cancelarla', async () => {
    mockedShow.mockResolvedValue(makeMatch(2))
    mockedLeave.mockResolvedValue(makeMatch(1))
    const { wrapper, router } = await mountPage(201)
    try {
      expect(wrapper.get('h1').text()).toBe('4 en línea')
      expect(wrapper.text()).not.toContain('Partida #7')
      expect(wrapper.text()).not.toContain('Si salís, dejás tu lugar libre')

      const salir = wrapper
        .findAll('header button')
        .find((button) => button.text() === 'Salir de la sala')
      const panel = wrapper.get('#leave-confirmation')
      expect(panel.isVisible()).toBe(false)
      await salir!.trigger('click')
      expect(panel.isVisible()).toBe(true)
      expect(salir!.attributes('aria-expanded')).toBe('true')

      const cancel = panel.findAll('button').find((button) => button.text() === 'Cancelar')
      await cancel!.trigger('click')
      expect(panel.isVisible()).toBe(false)
      expect(mockedLeave).not.toHaveBeenCalled()

      await salir!.trigger('click')
      const confirm = panel.findAll('button').find((button) => button.text() === 'Confirmar salida')
      await confirm!.trigger('click')
      await flushPromises()
      expect(mockedLeave).toHaveBeenCalledOnce()
      expect(mockedLeave).toHaveBeenCalledWith(7)
      expect(router.currentRoute.value.name).toBe('GameInfo')
    } finally {
      wrapper.unmount()
    }
  })

  it('espera el estado real, descarta revisiones anteriores y cierra la conexión al salir', async () => {
    const proto = MatchHubClient.prototype
    const connect = vi.spyOn(proto, 'connect').mockResolvedValue()
    const disconnect = vi.spyOn(proto, 'disconnect').mockResolvedValue()
    vi.spyOn(proto, 'status', 'get').mockReturnValue('connected')
    const request = vi.spyOn(proto, 'requestSnapshot').mockResolvedValue(null)
    const connection = vi.spyOn(proto, 'onStatusChange')
    const listen = vi.spyOn(proto, 'onStateUpdated')
    const detail = { ...makeMatch(2), status: MatchStatus.Started, revision: 2, joinCode: null }
    mockedShow.mockResolvedValue(detail)
    const { wrapper } = await mountPage(200, true)
    expect(connect).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('Cargando la partida')
    const update = listen.mock.calls[0]![0]
    const state = {
      status: MatchStatus.Started,
      revision: 3,
      state: { boardState: Array.from({ length: 6 }, () => Array<number>(7).fill(0)), turn: 2 },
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
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(request).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('Sincronizando tablero…')
    wrapper.unmount()
    expect(disconnect).toHaveBeenCalledOnce()
  })

  it('mantiene el indicador de turno mientras el tablero espera el resultado de la jugada', async () => {
    const proto = MatchHubClient.prototype
    vi.spyOn(proto, 'connect').mockResolvedValue()
    vi.spyOn(proto, 'disconnect').mockResolvedValue()
    vi.spyOn(proto, 'status', 'get').mockReturnValue('connected')
    const send = vi.spyOn(proto, 'sendAction').mockResolvedValue(null)
    const connection = vi.spyOn(proto, 'onStatusChange')
    const listen = vi.spyOn(proto, 'onStateUpdated')
    mockedShow.mockResolvedValue({
      ...makeMatch(2),
      status: MatchStatus.Started,
      revision: 3,
      joinCode: null,
    })

    const { wrapper } = await mountPage(200, true)
    try {
      connection.mock.calls[0]![0]('connected')
      const update = listen.mock.calls[0]![0]
      const state = {
        status: MatchStatus.Started,
        revision: 3,
        state: { boardState: Array.from({ length: 6 }, () => Array<number>(7).fill(0)), turn: 1 },
        activeSeats: [1],
        result: null,
      }
      update(state)
      await vi.dynamicImportSettled()
      await flushPromises()

      const column = wrapper.get<HTMLButtonElement>(
        'button[aria-label="Soltar ficha en columna 1"]',
      )
      const feedback = wrapper.get('.feedback')
      const turnMessage = feedback.text()
      expect(turnMessage).toContain('Tu turno')
      expect(column.element.disabled).toBe(false)

      await column.trigger('click')
      expect(send).toHaveBeenCalledWith('PlacePiece', { column: 0 }, 3)
      expect(column.element.disabled).toBe(true)
      expect(feedback.text()).toBe(turnMessage)
      expect(feedback.classes()).toContain('active')

      update({ ...state, revision: 4, activeSeats: [2] })
      await flushPromises()
      expect(feedback.text()).toContain('Turno de Jugador1')
    } finally {
      wrapper.unmount()
    }
  })

  it('mantiene visible el resultado al volver a la pestaña y durante una reconexión', async () => {
    const proto = MatchHubClient.prototype
    vi.spyOn(proto, 'connect').mockResolvedValue()
    vi.spyOn(proto, 'disconnect').mockResolvedValue()
    vi.spyOn(proto, 'status', 'get').mockReturnValue('connected')
    const request = vi.spyOn(proto, 'requestSnapshot').mockResolvedValue(null)
    const listen = vi.spyOn(proto, 'onStateUpdated')
    const connection = vi.spyOn(proto, 'onStatusChange')
    mockedShow.mockResolvedValue({
      ...makeMatch(2),
      status: MatchStatus.Finished,
      revision: 8,
      endReason: MatchEndReason.Win,
      winnerSeats: [2],
      joinCode: null,
    })

    const { wrapper } = await mountPage(200, true)
    try {
      listen.mock.calls[0]![0]({
        status: MatchStatus.Finished,
        revision: 8,
        state: { boardState: Array.from({ length: 6 }, () => Array<number>(7).fill(0)), turn: 2 },
        activeSeats: [],
        result: { reason: MatchEndReason.Win, winnerSeats: [2] },
      })
      await flushPromises()
      expect(wrapper.get('.feedback h2').text()).toBe('Fin de la partida')

      mockedShow.mockClear()
      window.dispatchEvent(new Event('focus'))
      await flushPromises()
      expect(wrapper.get('.feedback h2').text()).toBe('Fin de la partida')
      expect(mockedShow).not.toHaveBeenCalled()
      expect(request).not.toHaveBeenCalled()

      connection.mock.calls[0]![0]('reconnecting')
      await flushPromises()
      expect(wrapper.get('.feedback h2').text()).toBe('Fin de la partida')
      expect(wrapper.get('.feedback p').text()).toBe('Ganó Jugador1.')
    } finally {
      wrapper.unmount()
    }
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
      const { wrapper } = await mountPage(userId, true)
      expect(connect).toHaveBeenCalledTimes(allowed ? 1 : 0)
      wrapper.unmount()
    },
  )
})
