import {
  SignalRConnection,
  type AccessTokenFactory,
  type JsonValue,
  type RealtimeConnectionStatus,
  type RealtimeStatusListener,
} from './signalRConnection'

export interface MatchHubClientOptions {
  hubUrl: string
  matchId: number
  accessTokenFactory: AccessTokenFactory
}

export type MatchEndedEvent = { reason: number; winnerSeats: number[] }
export type ActionRejection = { code: string; message: string }
export type PlayerPresenceEvent = { matchId: number; userId: number }
export type StateUpdated<TState> = {
  status: number
  revision: number
  state: TState
  activeSeats: number[]
  result: MatchEndedEvent | null
}

/**
 * Contrato cliente del `MatchHub` de la API.
 * El hub requiere el identificador de partida al conectar y recibe las acciones
 * mediante `SendAction(actionType, payload, expectedRevision)`.
 */
export class MatchHubClient<TState extends JsonValue = JsonValue> {
  private readonly connection: SignalRConnection

  constructor({ hubUrl, matchId, accessTokenFactory }: MatchHubClientOptions) {
    if (!Number.isSafeInteger(matchId) || matchId <= 0) {
      throw new RangeError('matchId debe ser un entero positivo.')
    }

    const url = new URL(hubUrl)
    url.searchParams.set('matchId', String(matchId))

    this.connection = new SignalRConnection({
      url: url.toString(),
      accessTokenFactory,
    })
  }

  get status(): RealtimeConnectionStatus {
    return this.connection.status
  }

  connect(): Promise<void> {
    return this.connection.connect()
  }

  disconnect(): Promise<void> {
    return this.connection.disconnect()
  }

  sendAction(actionType: string, payload: JsonValue, expectedRevision: number): Promise<null> {
    return this.connection.invoke('SendAction', actionType, payload, expectedRevision)
  }

  requestSnapshot(): Promise<null> {
    return this.connection.invoke('RequestSnapshot')
  }

  onPresence(
    event: 'PlayerDisconnected' | 'PlayerReconnected',
    handler: (player: PlayerPresenceEvent) => void,
  ) {
    return this.connection.on<[PlayerPresenceEvent]>(event, handler)
  }

  onStateUpdated(handler: (state: StateUpdated<TState>) => void): () => void {
    return this.connection.on<[StateUpdated<TState>]>('StateUpdated', handler)
  }

  onActionRejected(handler: (reason: ActionRejection) => void): () => void {
    return this.connection.on<[ActionRejection]>('ActionRejected', handler)
  }

  onMatchEnded(handler: (event: MatchEndedEvent) => void): () => void {
    return this.connection.on<[MatchEndedEvent]>('MatchEnded', handler)
  }

  onStatusChange(listener: RealtimeStatusListener): () => void {
    return this.connection.onStatusChange(listener)
  }
}
