import { MatchStatus, ParticipantType, type MatchDto } from '../types'
export function boardPlayer(room: MatchDto, user: number | null) {
  if (
    room.revision === null ||
    room.status === MatchStatus.Pending ||
    (room.status === MatchStatus.Canceled && room.revision === 0)
  )
    return
  return room.participants.find(
    (p) =>
      p.userId === user &&
      p.type === ParticipantType.Player &&
      p.seat !== null &&
      (room.status !== MatchStatus.Started || !p.abandonedAt),
  )
}
