import { defineStore } from 'pinia'

export interface MatchesListView {
  page: number
  pageSize: number
  search: string
  gameId: number | null
  status: number | null
  visibility: number | null
  sort: string
  filtersOpen: boolean
  scrollTop: number
}

export const useMatchesListViewStore = defineStore('matchesListView', () => {
  const views = new Map<string, MatchesListView>()

  return {
    read: (key: string) => views.get(key),
    save: (key: string, view: MatchesListView) => views.set(key, view),
  }
})
