import { test, expect, type Page } from '@playwright/test'

async function createConnectFourRoom(page: Page) {
  await page
    .locator('article')
    .filter({ hasText: '4 en línea' })
    .getByRole('link', { name: 'Ver juego' })
    .first()
    .click()
  await page.getByRole('button', { name: 'Crear partida' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Crear partida' }).click()
  const invite = page.getByLabel('Enlace de invitación')
  await expect(invite).toBeVisible()
  return invite.inputValue()
}

async function startConnectFour(page: Page, rival: Page) {
  await page.goto('/games')
  await rival.goto(await createConnectFourRoom(page))
  await expect(rival.getByRole('heading', { name: '4 en línea', exact: true })).toBeVisible()
  await rival.getByRole('button', { name: 'Unirse', exact: true }).click()
  await expect(page).toHaveURL(/\/matches\/\d+\/play$/)
  await expect(rival).toHaveURL(page.url())
}

test('dos invitados juegan, retoman la partida y consultan el resultado', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(90000)
  const guest = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } })
  try {
    let rival = await guest.newPage()
    await startConnectFour(page, rival)
    const column = (p: typeof page, n: number) =>
      p.getByRole('button', { name: 'Soltar ficha en columna ' + n, exact: true })
    await expect(column(rival, 1)).toBeDisabled()
    await column(page, 1).click()
    await expect(column(rival, 2)).toBeEnabled()
    await rival.close()
    rival = await guest.newPage()
    await rival.goto('/')
    const overlay = rival.getByRole('complementary', { name: 'Partidas que podés retomar' })
    await expect(overlay).toBeVisible()
    await expect(rival.getByRole('region', { name: 'Tus partidas en curso' })).toHaveCount(0)
    await overlay.getByRole('link', { name: 'Retomar partida', exact: true }).click()
    await expect(rival.getByRole('heading', { name: 'Tu turno' })).toBeVisible()
    expect(
      await rival.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
    await rival.reload()
    await expect(column(rival, 2)).toBeEnabled()
    const playUrl = rival.url()
    await rival.getByRole('button', { name: 'Salir de la vista' }).click()
    await expect(rival).toHaveURL(/\/dashboard$/)
    const progress = overlay.getByRole('progressbar', { name: 'Tiempo para volver a la partida' })
    await expect(overlay.getByRole('heading', { name: /4 en línea/ })).toBeVisible()
    await expect(overlay).toHaveCSS('position', 'fixed')
    await expect(overlay).toHaveCSS('right', '16px')
    await expect(overlay).toHaveCSS('bottom', '16px')
    expect(await overlay.evaluate((card) => card.getBoundingClientRect().left)).toBeGreaterThan(48)
    const abandon = overlay.getByRole('button', { name: 'Abandonar' })
    await expect(abandon).toBeVisible()
    expect(
      await abandon.evaluate((button) => {
        const title = button.closest('article')?.querySelector('h2')
        return title && button.getBoundingClientRect().left >= title.getBoundingClientRect().right
      }),
    ).toBe(true)
    await expect(progress).toBeVisible()
    const initial = await progress.evaluate((bar: HTMLProgressElement) => bar.value)
    await expect
      .poll(() => progress.evaluate((bar: HTMLProgressElement) => bar.value))
      .toBeLessThan(initial)

    const otherTab = await guest.newPage()
    await otherTab.goto(playUrl)
    await expect(column(otherTab, 2)).toBeEnabled()
    await expect(progress).toBeHidden()
    await otherTab.close()
    await expect(progress).toBeVisible()

    await rival.getByRole('link', { name: 'Ver catálogo' }).click()
    await expect(rival).toHaveURL(/\/games$/)
    await expect(progress).toBeVisible()
    await createConnectFourRoom(rival)
    await expect(rival).toHaveURL(/\/matches\/\d+$/)
    await expect(overlay).toBeHidden()
    await rival
      .getByRole('navigation', { name: 'Migas de pan' })
      .getByRole('link', { name: 'Juegos', exact: true })
      .click()
    await expect(progress).toBeVisible()

    await overlay.getByRole('link', { name: 'Retomar partida', exact: true }).click()
    await expect(rival).toHaveURL(playUrl)
    await expect(overlay).toBeHidden()
    for (const [p, n] of [
      [rival, 2],
      [page, 1],
      [rival, 2],
      [page, 1],
      [rival, 2],
      [page, 1],
    ] as const)
      await column(p, n).click()
    for (const p of [page, rival]) {
      await expect(p.getByText(/^Ganó /)).toBeVisible()
      await expect(p.getByRole('heading', { name: 'Tablero final' })).toBeVisible()
      await expect(column(p, 1)).toHaveCount(0)
      await expect(p.locator('[data-piece="1"]')).toHaveCount(4)
    }
    await expect(page.getByRole('heading', { name: '¡Ganaste!' })).toBeVisible()
    await expect(rival.getByRole('heading', { name: 'Fin de la partida' })).toBeVisible()
    await expect(page.locator('.cell.win')).toHaveCount(4)
    await page.reload()
    await expect(page.getByText(/^Ganó /)).toBeVisible()
  } finally {
    await guest.close()
  }
})

test('permite abandonar desde el aviso global en el listado de partidas', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(90000)
  const guest = await browser.newContext({ baseURL })
  try {
    const rival = await guest.newPage()
    await startConnectFour(page, rival)
    await expect(rival.getByRole('heading', { name: /^Turno de/ })).toBeVisible()
    await rival.getByRole('button', { name: 'Salir de la vista' }).click()
    await rival
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Partidas' })
      .click()
    await expect(rival).toHaveURL(/\/matches$/)
    const overlay = rival.getByRole('complementary', { name: 'Partidas que podés retomar' })
    await expect(rival.getByRole('link', { name: 'Retomar partida' })).toBeHidden()
    await overlay.getByRole('button', { name: 'Abandonar' }).click()
    const confirmation = rival.getByRole('dialog', { name: '¿Querés abandonar la partida?' })
    await confirmation.getByRole('button', { name: 'Abandonar partida' }).click()
    await expect(overlay).toBeHidden()
    await expect(page.getByText(/^Ganó .+ por abandono\.$/)).toBeVisible()
  } finally {
    await guest.close()
  }
})
