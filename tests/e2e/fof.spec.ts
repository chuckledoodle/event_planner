/**
 * Friends-of-friends page — logged in as Alice.
 * Carol is Alice's FOF via Bob (Bob has allowlisted Carol).
 * Eve has no connection to Alice and must NOT appear.
 * Dave is Alice's direct friend (not FOF) — should not appear here.
 */
import { test, expect } from 'playwright/test'

test('FOF page loads', async ({ page }) => {
  await page.goto('/friends-of-friends')
  await expect(page).toHaveURL('/friends-of-friends')
})

test('Carol appears as FOF via Bob', async ({ page }) => {
  await page.goto('/friends-of-friends')
  await expect(page.getByText("Carol's Comedy Set")).toBeVisible({ timeout: 10_000 })
})

test('FOF shows "via Bob" mutual friend indicator after clicking a Carol event', async ({ page }) => {
  await page.goto('/friends-of-friends')
  const pill = page.getByRole('button', { name: /Carol's Comedy Set/i }).first()
  await expect(pill).toBeVisible({ timeout: 10_000 })
  await pill.click()
  // Detail panel shows the mutual friend ("via Bob Test")
  await expect(page.getByText('Bob Test')).toBeVisible()
})

test('Eve does NOT appear on FOF page (no connection)', async ({ page }) => {
  await page.goto('/friends-of-friends')
  await expect(page.getByText("Eve's Private Rooftop")).not.toBeVisible()
  await expect(page.getByText('Eve Test')).not.toBeVisible()
})

test('Dave does NOT appear on FOF page (direct friend, not FOF)', async ({ page }) => {
  await page.goto('/friends-of-friends')
  await expect(page.getByText("Dave's Birthday Bash")).not.toBeVisible()
})

test('clicking FOF calendar pill shows detail with mutual friend', async ({ page }) => {
  await page.goto('/friends-of-friends')
  const pill = page.getByRole('button', { name: /Carol's Comedy Set/i }).first()
  await expect(pill).toBeVisible({ timeout: 10_000 })
  await pill.click()
  await expect(page.getByText('Carol Test')).toBeVisible()
  await expect(page.getByText('Bob Test')).toBeVisible()
})
