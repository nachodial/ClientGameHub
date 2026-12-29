import type { MatchDto } from '@/features/matches/types'
import type { StateUpdated } from '@/shared/lib/realtime/matchHubClient'
import type { JsonValue } from '@/shared/lib/realtime/signalRConnection'
export interface GameInput {
  snapshot: StateUpdated<JsonValue>
  participants: MatchDto['participants']
  configurations: MatchDto['configurations']
  seat: number
  enabled: boolean
  rejection: string
  send: (type: string, payload: JsonValue, revision: number) => void
}
