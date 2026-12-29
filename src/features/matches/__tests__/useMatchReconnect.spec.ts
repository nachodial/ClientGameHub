import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { matchesApi } from '../api/matchesApi'
import { useMatchReconnect } from '../composables/useMatchReconnect'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('usa el plazo del servidor y lo vuelve a consultar cuando cambia la presencia', async () => {
  vi.useFakeTimers()
  const status = vi.spyOn(matchesApi, 'reconnectStatus')
  const leave = vi.spyOn(matchesApi, 'leave')
  const expired = vi.fn()
  status
    .mockResolvedValueOnce({ gracePeriodMs: 30000, remainingMs: 30000 })
    .mockResolvedValueOnce({ gracePeriodMs: 30000, remainingMs: null })
    .mockResolvedValueOnce({ gracePeriodMs: 30000, remainingMs: 500 })
    .mockResolvedValueOnce({ gracePeriodMs: 30000, remainingMs: 0 })

  const wrapper = mount(
    defineComponent({
      setup: () => useMatchReconnect(42, expired),
      render: () => null,
    }),
  )
  try {
    await vi.advanceTimersByTimeAsync(400)
    expect(wrapper.vm.gracePeriodMs).toBe(30000)
    expect(wrapper.vm.remainingMs).toBe(29600)

    await vi.advanceTimersByTimeAsync(600)
    expect(wrapper.vm.remainingMs).toBeNull()
    expect(expired).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.vm.remainingMs).toBe(500)
    await vi.advanceTimersByTimeAsync(500)
    expect(expired).toHaveBeenCalledOnce()
    expect(leave).not.toHaveBeenCalled()
  } finally {
    wrapper.unmount()
  }
})
