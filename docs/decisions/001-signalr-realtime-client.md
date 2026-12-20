# ADR-001: Cliente SignalR separado por transporte y hub de dominio

## Status

Accepted

## Date

2026-10-19

## Context

El cliente HTTP ya centraliza la URL, los tokens y las preocupaciones de sesión. Las partidas en tiempo real usan `MatchHub`, que no es un hub genérico: requiere `matchId` en la URL de conexión, autentica al participante y acepta comandos mediante `SendAction(actionType, payload, expectedRevision)`. Envía actualizaciones con `StateUpdated`, rechazos con `ActionRejected` y el resultado de partidas finalizadas con `MatchEnded`.

Permitir que cada vista cree su propio `HubConnection` repetiría ese contrato, dificultaría limpiar suscripciones y haría que otros hubs futuros hereden detalles de partidas.

## Decision

Usar dos capas en `src/shared/lib/realtime/`:

- `SignalRConnection`: transporte reutilizable que configura el token actual, el ciclo de vida, la reconexión automática y las suscripciones.
- `MatchHubClient`: cliente de dominio que añade el `matchId` validado y expone únicamente los comandos y eventos del `MatchHub`.

`createMatchHubClient(matchId)` aplica el hub configurado (`VITE_MATCH_HUB_URL`, o `/hubs/game` junto al origen de la API) y el token reactivo de la sesión. Los consumidores deben conservar el cierre de cada suscripción y llamar a `disconnect()` al abandonar una partida.

Mientras la sala espera, `useMatchLobby` se une a su grupo en `/hubs/realtime` y vuelve a consultar el detalle HTTP después de cada suscripción. Al comenzar, `useMatchState` abre `/hubs/game?matchId=…`. Mantener solo la conexión general durante el juego no conserva la presencia del jugador.

Cada conexión al juego recibe un estado completo con `status`, `revision`, `state`, `activeSeats` y `result`. Se descartan revisiones anteriores. Al reconectar se espera el estado completo, incluso si la revisión coincide. Para recuperarlo se puede invocar `requestSnapshot()`. Las partidas finalizadas o canceladas con tablero admiten consulta en modo lectura.

```ts
import { createMatchHubClient } from '@/shared/lib/realtime'

const hub = createMatchHubClient(matchId)
const stopState = hub.onStateUpdated(snapshot => render(snapshot.state, snapshot.revision))
const stopRejected = hub.onActionRejected(({ code, message }) => showError(code, message))
await hub.connect()

// Al salir de la vista
stopState()
stopRejected()
await hub.disconnect()
```

## Alternatives Considered

### Usar `HubConnection` directamente en cada componente

Rechazado: duplica la construcción de URL, el token y el ciclo de vida, y permite invocar nombres de métodos arbitrarios sin reflejar el contrato del backend.

### Un singleton global para todas las partidas

Rechazado: una conexión incluye un único `matchId`. Reutilizarla entre rutas puede dejar suscripciones o contexto de partida obsoletos. El factory crea una instancia explícita por partida.

### Modelar cada estado de juego en la capa compartida

Rechazado: `shared` no debe conocer juegos concretos. El estado de `StateUpdated` es genérico y cada feature lo tipa al consumirlo.

## Consequences

- Las nuevas integraciones de hub reutilizan `SignalRConnection` y definen un cliente de dominio pequeño.
- La reconexión automática solo cubre conexiones ya establecidas; un fallo inicial de `connect()` se propaga al consumidor, que puede presentar un error o permitir reintento.
- La autenticación depende del token activo al iniciar o reconectar. SignalR puede transmitirlo como `access_token` en el query string cuando el navegador usa WebSockets, comportamiento propio del cliente oficial.
