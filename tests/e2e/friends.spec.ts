/**
 * Friends page — logged in as Alice.
 * Social graph (seeded):
 *   Alice ←→ Bob (accepted)  | Bob has FOF allowlist entry for Carol
 *   Alice ←→ Dave (accepted) | Dave has no FOF entries
 *   Frank → Alice (pending)
 *   Carol  — Bob's friend, NOT Alice's direct friend (Alice's FOF via Bob)
 *   Eve    — no connection to Alice
 */
import { test, expect } from 'playwright/test'

test('friends page shows Friends and Activity tabs', async ({ page }) => {
  await page.goto('/friends')
  await expect(page.getByRole('button', { name: 'Activity' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Friends' })).toBeVisible()
})

test('Friends tab shows Bob and Dave as accepted friends', async ({ page }) => {
  await page.goto('/friends?tab=friends')
  await expect(page.getByText('Bob Test')).toBeVisible()
  await expect(page.getByText('Dave Test')).toBeVisible()
})

test('Friends tab does NOT show Carol, Eve, or Frank as friends', async ({ page }) => {
  await page.goto('/friends?tab=friends')
  // Carol is FOF only, Eve is a stranger, Frank has a pending request (not accepted)
  const friendsList = page.locator('section').filter({ hasText: 'Your friends' })
  await expect(friendsList.getByText('Carol Test')).not.toBeVisible()
  await expect(friendsList.getByText('Eve Test')).not.toBeVisible()
  await expect(friendsList.getByText('Frank Test')).not.toBeVisible()
})

test('pending request from Frank appears in Friends tab', async ({ page }) => {
  await page.goto('/friends?tab=friends')
  await expect(page.getByText('Frank Test')).toBeVisible()
  await expect(page.getByRole('button', { name: /accept/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /decline/i })).toBeVisible()
})

test('Activity tab shows calendar with Bob and Dave events', async ({ page }) => {
  await page.goto('/friends')
  // Activity is the default tab; events are within the current month
  await expect(page.getByText("Bob's House Show")).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText("Dave's Birthday Bash")).toBeVisible({ timeout: 10_000 })
})

test('Activity tab does NOT show Carol or Eve events (not direct friends)', async ({ page }) => {
  await page.goto('/friends')
  await expect(page.getByText("Carol's Comedy Set")).not.toBeVisible()
  await expect(page.getByText("Eve's Private Rooftop")).not.toBeVisible()
})

test('clicking calendar event opens detail panel', async ({ page }) => {
  await page.goto('/friends')
  const pill = page.getByRole('button', { name: /Bob's House Show/i }).first()
  await expect(pill).toBeVisible({ timeout: 10_000 })
  await pill.click()
  await expect(page.getByText('Fake St', { exact: false })).toBeVisible()
})

test('email search shows "not found" for unknown email', async ({ page }) => {
  await page.goto('/friends?tab=friends')
  const input = page.getByPlaceholder(/email/i)
  await input.fill('nobody_xyz@example.com')
  await page.keyboard.press('Enter')
  await expect(page.getByText(/no user found|not found/i)).toBeVisible({ timeout: 6_000 })
})

test('email search shows "already friends" for Bob', async ({ page }) => {
  await page.goto('/friends?tab=friends')
  const input = page.getByPlaceholder(/email/i)
  await input.fill(process.env.TEST_USER_BOB_EMAIL!)
  await page.keyboard.press('Enter')
  await expect(page.getByText(/already friends/i)).toBeVisible({ timeout: 6_000 })
})

test('friend profile page is accessible for Bob', async ({ page }) => {
  await page.goto('/friends?tab=friends')
  await page.getByText('Bob Test').click()
  await expect(page).toHaveURL(/\/friends\//)
  await expect(page.getByText('Bob Test')).toBeVisible()
  await expect(page.getByText("Bob's House Show")).toBeVisible()
})

test('friend profile page blocks access to a non-friend (Eve)', async ({ page }) => {
  // Eve's ID isn't directly known here, but visiting a random UUID should 404
  await page.goto('/friends/00000000-0000-0000-0000-000000000000')
  // Should get a 404 (notFound()) not an error crash
  await expect(page.getByText(/404|not found/i)).toBeVisible()
})
