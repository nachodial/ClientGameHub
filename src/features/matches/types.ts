import type { ConfigurationDataType } from '@/features/games/types'

export const MatchEndReason = { Win: 0, Draw: 1, Abandoned: 2, Timeout: 3 } as const
export type MatchEndReason = (typeof MatchEndReason)[keyof typeof MatchEndReason]

// El backend serializa los enums como números (System.Text.Json por defecto).
const MatchStatus = {
  Pending: 0,
  Started: 1,
  Finished: 2,
  Canceled: 3,
} as const

type MatchStatus = (typeof MatchStatus)[keyof typeof MatchStatus]

const MatchVisibility = {
  Public: 0,
  Private: 1,
  FriendsOnly: 2,
} as const

type MatchVisibility = (typeof MatchVisibility)[keyof typeof MatchVisibility]

const ParticipantType = {
  Player: 0,
  Spectator: 1,
} as const

type ParticipantType = (typeof ParticipantType)[keyof typeof ParticipantType]

interface MatchParticipantDto {
  id: number
  userId: number
  nickname: string
  avatar: string | null
  seat: number | null
  type: ParticipantType
  abandonedAt: string | null
}

interface MatchConfigurationDto {
  id: number
  gameConfigurationId: number
  configId: number
  name: string
  displayName: string
  dataType: ConfigurationDataType
  order: number
  optionName: string | null
  optionDisplayName: string | null
  value: string
}

interface MatchDto {
  id: number
  gameId: number
  gameModule: string
  gameVersion: number
  engineVersion: number
  minPlayers: number
  maxPlayers: number | null
  maxDuration: string | null
  creatorUserId: number | null
  revision: number | null
  winnerSeats: number[]
  endReason: MatchEndReason | null
  startErrorCode?: string
  /** Id del participante que actualmente es dueño. */
  ownerId: number | null
  isCustomMatch: boolean
  status: MatchStatus
  visibility: MatchVisibility
  /** Solo llega al dueño mientras la sala espera. */
  joinCode: string | null
  createdAt: string
  endedAt: string | null
  participants: MatchParticipantDto[]
  configurations: MatchConfigurationDto[]
}

interface MatchListQuery {
  gameId?: number
  status?: MatchStatus
  visibility?: MatchVisibility
  participantUserId?: number
  createdFrom?: string
  createdTo?: string
  search?: string
  page?: number
  pageSize?: number
  sort?: string
}

interface MatchReconnectStatus {
  gracePeriodMs: number
  /** Null mientras quede alguna conexión al tablero. */
  remainingMs: number | null
}

interface MatchConfigurationRequest {
  gameConfigurationId: number
  value: string
}

interface CreateCustomMatchRequest {
  gameId: number
  visibility: MatchVisibility
  password?: string | null
  seat?: number | null
  configurations?: MatchConfigurationRequest[]
}

interface JoinMatchRequest {
  password?: string | null
  seat?: number | null
  type: typeof ParticipantType.Player
}

export { MatchStatus, MatchVisibility, ParticipantType }
export type {
  CreateCustomMatchRequest,
  JoinMatchRequest,
  MatchConfigurationDto,
  MatchConfigurationRequest,
  MatchDto,
  MatchListQuery,
  MatchParticipantDto,
  MatchReconnectStatus,
}
