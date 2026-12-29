import { connectFour } from './connect-four'
const modules = new Map([connectFour].map((game) => [game.module, game.versions]))
export function resolveGame(module: string, version: number) {
  return modules.get(module)?.get(version)
}
