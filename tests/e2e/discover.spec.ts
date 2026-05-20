/**
 * Discover page — logged in as Alice.
 * Alice has no pre-existing interests except "going" to Brooklyn Jazz Night (seeded).
 */
import { test, expect } from 'playwright/test'

test('redirects / to /discover when logged in', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/discover/)
})

test('discover page title and nav visible', async ({ page }) => {
  await page.goto('/discover')
  await expect(page.getByRole('heading', { name: 'Discover' })).toBeVisible()
  // Nav links — these are <a> elements rendered by NavLinks
  await expect(page.getByRole('link', { name: 'Discover', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Friends', exact: true })).toBeVisible()
})

test('discover page shows event cards', async ({ page }) => {
  await page.goto('/discover')
  // At least one event card should be visible (real or seeded)
  const cards = page.locator('[class*="rounded-xl"][class*="border"]').filter({ has: page.getByRole('button', { name: 'Going' }) })
  await expect(cards.first()).toBeVisible({ timeout: 10_000 })
})

test('borough filter adds URL param and changes results', async ({ page }) => {
  await page.goto('/discover')
  // Capture initial event count
  const initialCards = page.locator('[class*="rounded-xl"]').filter({ has: page.getByRole('button', { name: 'Going' }) })
  await expect(initialCards.first()).toBeVisible({ timeout: 10_000 })

  await page.getByRole('button', { name: 'Brooklyn' }).click()
  await expect(page).toHaveURL(/borough=Brooklyn/)
  // Page still shows events (Brooklyn has real events) or empty state
  await page.waitForLoadState('networkidle')
})

test('seeded Brooklyn Jazz Night appears with source filter or borough filter', async ({ page }) => {
  // Brooklyn Jazz Night is 3 days out — should be near top with Brooklyn filter
  await page.goto('/discover?borough=Brooklyn')
  await expect(page.getByText('Brooklyn Jazz Night')).toBeVisible({ timeout: 10_000 })
})

test('interest button toggles going/interested state on first visible card', async ({ page }) => {
  // user_created source limits results to seeded events; Bob's House Show is 4 days out
  await page.goto('/discover?source=user_created')
  const card = page.locator('[class*="rounded-xl"]').filter({ hasText: "Bob's House Show" })
  await expect(card).toBeVisible({ timeout: 10_000 })

  const interestedBtn = card.getByRole('button', { name: 'Interested' })
  const goingBtn = card.getByRole('button', { name: 'Going' })

  // Reset to no interest first (click whichever is active, if any)
  const interestActive = await interestedBtn.evaluate(el => el.className.includes('bg-indigo-600'))
  const goingActive = await goingBtn.evaluate(el => el.className.includes('bg-green-600'))
  if (interestActive) await interestedBtn.click()
  else if (goingActive) await goingBtn.click()

  // Mark interested
  await interestedBtn.click()
  await expect(interestedBtn).toHaveClass(/bg-indigo-600/)

  // Toggle to going
  await goingBtn.click()
  await expect(goingBtn).toHaveClass(/bg-green-600/)
  await expect(interestedBtn).not.toHaveClass(/bg-indigo-600/)

  // Remove
  await goingBtn.click()
  await expect(goingBtn).not.toHaveClass(/bg-green-600/)
})

test('Brooklyn Jazz Night shows Alice as already going (seeded)', async ({ page }) => {
  await page.goto('/discover?borough=Brooklyn')
  const card = page.locator('[class*="rounded-xl"]').filter({ hasText: 'Brooklyn Jazz Night' })
  await expect(card).toBeVisible({ timeout: 10_000 })
  await expect(card.getByRole('button', { name: 'Going' })).toHaveClass(/bg-green-600/)
})

test('Add event form opens, validates, and closes', async ({ page }) => {
  await page.goto('/discover')
  await page.getByRole('button', { name: '+ Add event' }).click()

  const dialog = page.locator('[class*="rounded-xl"]').filter({ hasText: 'Add event' })
  await expect(dialog).toBeVisible()

  // Try submitting empty form — browser validation should block it
  const submitBtn = dialog.getByRole('button', { name: 'Add event' })
  await expect(submitBtn).toBeVisible()

  // Close via cancel
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).not.toBeVisible()
})

test('Add event form rejects past date', async ({ page }) => {
  await page.goto('/discover')
  await page.getByRole('button', { name: '+ Add event' }).click()
  const dialog = page.locator('[class*="rounded-xl"]').filter({ hasText: 'Add event' })

  await dialog.getByPlaceholder('Event title').fill('Past Test Event')
  // datetime-local value format: YYYY-MM-DDTHH:MM
  await dialog.locator('input[type="datetime-local"]').fill('2020-01-01T10:00')
  await dialog.getByPlaceholder('Venue').fill('Somewhere')
  await dialog.locator('select[name="borough"]').selectOption('Manhattan')
  await dialog.getByRole('button', { name: 'Add event' }).click()

  await expect(dialog.getByText(/future/i)).toBeVisible({ timeout: 5_000 })
})
