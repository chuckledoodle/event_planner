import { test, expect } from 'playwright/test'

// These tests run WITHOUT the storageState — they verify unauthenticated behavior.
test.use({ storageState: { cookies: [], origins: [] } })

test('unauthenticated / redirects to login', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/auth\/login/)
})

test('unauthenticated /discover redirects to login with next param', async ({ page }) => {
  await page.goto('/discover')
  await expect(page).toHaveURL(/\/auth\/login\?next=%2Fdiscover/)
})

test('unauthenticated /friends redirects to login', async ({ page }) => {
  await page.goto('/friends')
  await expect(page).toHaveURL(/\/auth\/login/)
})

test('login page renders sign-in form and Google button', async ({ page }) => {
  await page.goto('/auth/login')
  await expect(page.getByRole('heading', { name: 'event_planner' })).toBeVisible()
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.getByLabel('Password')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Google/ })).toBeVisible()
})

test('sign-in with bad credentials shows error', async ({ page }) => {
  await page.goto('/auth/login')
  await page.getByLabel('Email').fill('nobody@example.com')
  await page.getByLabel('Password').fill('wrongpass')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText(/invalid|wrong|credentials/i)).toBeVisible({ timeout: 8_000 })
})

test('authenticated user visiting /auth/login redirects away', async ({ page }) => {
  // storageState is overridden to empty above, so sign in properly first
  // then verify the redirect. We do this in a fresh context here.
  // This test is handled by the auth.spec since it needs actual session.
  // Skipped here — covered in discover.spec.ts instead.
  test.skip()
})
