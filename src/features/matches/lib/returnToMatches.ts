import type { Router } from 'vue-router'

/** Recupera el listado de origen si se llegó a la partida desde uno. */
export function returnToMatches(router: Router): string | undefined {
  const back = router.options.history.state.back
  if (typeof back !== 'string') return
  const route = router.resolve(back)
  if (route.name === 'Matches' || (route.name === 'GameInfo' && route.query.tab === 'matches'))
    return route.fullPath
}
