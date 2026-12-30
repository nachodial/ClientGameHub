import { flushPromises, mount } from '@vue/test-utils'
import { AxiosError, type AxiosResponse } from 'axios'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import JoinMatchPage from '../pages/JoinMatchPage.vue'
import { matchesApi } from '../api/matchesApi'
import { useAuthStore } from '@/features/auth/stores/authStore'
import { gamesApi } from '@/features/games/api/gamesApi'
import {
  MatchStatus,
  MatchVisibility,
  ParticipantType,
  type JoinMatchRequest,
  type MatchDto,
} from '../types'

vi.mock('../api/matchesApi', () => ({
  matchesApi: {
    joinByCode: vi.fn<(joinCode: string, request: JoinMatchRequest) => Promise<MatchDto>>(),
    previewInvitation: vi.fn<(code: string) => Promise<MatchDto>>(),
    show: vi.fn<(matchId: number) => Promise<MatchDto>>(),
  },
}))
vi.mock('@/features/games/api/gamesApi', () => ({ gamesApi: { show: vi.fn() } }))

const mockedJoinByCode = vi.mocked(matchesApi.joinByCode)

const joinedMatch: MatchDto = {
  id: 42,
  gameId: 1,
  ownerId: 10,
  gameModule: 'connect-four',
  gameVersion: 1,
  engineVersion: 1,
  minPlayers: 2,
  maxPlayers: 4,
  maxDuration: null,
  creatorUserId: 5,
  revision: 0,
  endReason: null,
  winnerSeats: [],
  isCustomMatch: true,
  status: MatchStatus.Pending,
  visibility: MatchVisibility.Private,
  joinCode: 'invite-code',
  createdAt: '2026-10-20T18:30:00Z',
  endedAt: null,
  participants: [
    {
      id: 10,
      userId: 5,
      nickname: 'Ana',
      avatar: null,
      abandonedAt: null,
      seat: 1,
      type: ParticipantType.Player,
    },
  ],
  configurations: [],
}

async function mountAt(path: string, userId = 6) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/join', name: 'JoinMatch', component: JoinMatchPage },
      { path: '/matches/:matchId', name: 'MatchWaiting', component: { template: '<div />' } },
      { path: '/matches/:matchId/play', name: 'MatchPlay', component: { template: '<div />' } },
      { path: '/matches', name: 'Matches', component: { template: '<div />' } },
      { path: '/games/:gameId', name: 'GameInfo', component: { template: '<div />' } },
      { path: '/games', name: 'Games', component: { template: '<div />' } },
    ],
  })
  await router.push(path)
  await router.isReady()

  const pinia = createPinia()
  useAuthStore(pinia).user = {
    id: userId,
    nickname: 'Jugador',
    avatar: null,
    email: null,
    roles: ['Guest'],
  }
  const wrapper = mount(JoinMatchPage, { global: { plugins: [router, pinia] } })
  await flushPromises()

  return { wrapper, router }
}

describe('JoinMatchPage', () => {
  beforeEach(() => {
    mockedJoinByCode.mockReset()
    vi.mocked(matchesApi.previewInvitation).mockReset()
    vi.mocked(matchesApi.previewInvitation).mockResolvedValue(joinedMatch)
    vi.mocked(matchesApi.show).mockReset()
    vi.mocked(gamesApi.show).mockRejectedValue(new Error('Juego fuera del catálogo'))
  })

  it('muestra el juego, el anfitrión y los cupos antes de unirse', async () => {
    mockedJoinByCode.mockResolvedValue(joinedMatch)
    const { wrapper, router } = await mountAt('/join?code=invite-code')

    expect(wrapper.get('h1').text()).toBe('4 en línea')
    expect(wrapper.text()).toContain('Ana te invitó a jugar.')
    expect(wrapper.text()).toContain('1/4 jugadores')
    expect(mockedJoinByCode).not.toHaveBeenCalled()
    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(mockedJoinByCode).toHaveBeenCalledWith('invite-code', {
      type: ParticipantType.Player,
    })
    expect(router.currentRoute.value.name).toBe('MatchWaiting')
    expect(router.currentRoute.value.params.matchId).toBe('42')
  })

  it('lleva al tablero a quien ya participa aunque haya vencido la invitación', async () => {
    const gone = new AxiosError('Not found')
    gone.response = { status: 404 } as AxiosResponse
    vi.mocked(matchesApi.previewInvitation).mockRejectedValue(gone)
    vi.mocked(matchesApi.show).mockResolvedValue({
      ...joinedMatch,
      status: MatchStatus.Started,
      revision: 1,
    })
    const { router } = await mountAt('/join?code=invite-code&matchId=42', 5)

    expect(router.currentRoute.value.name).toBe('MatchPlay')
    expect(mockedJoinByCode).not.toHaveBeenCalled()
  })

  it('ofrece otras partidas del mismo juego si el enlace venció', async () => {
    const gone = new AxiosError('Not found')
    gone.response = { status: 404 } as AxiosResponse
    vi.mocked(matchesApi.previewInvitation).mockRejectedValue(gone)
    vi.mocked(matchesApi.show).mockResolvedValue(joinedMatch)
    const { wrapper } = await mountAt('/join?code=invite-code&matchId=42')

    expect(wrapper.get('[role="alert"]').text()).toContain('ya no está disponible')
    expect(wrapper.get('a').attributes('href')).toBe('/games/1?tab=matches')
    expect(mockedJoinByCode).not.toHaveBeenCalled()
  })

  it('shows an invalid state when the link has no code', async () => {
    const { wrapper } = await mountAt('/join')

    expect(wrapper.text()).toContain('Enlace inválido')
    expect(mockedJoinByCode).not.toHaveBeenCalled()
  })
})
