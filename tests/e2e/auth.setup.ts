/**
 * Runs once before all tests. Signs in as each test persona and saves
 * the browser storageState so individual specs can skip the login flow.
 */
import { test as setup, chromium } from 'playwright/test'
import path from 'path'
import fs from 'fs'

const AUTH_DIR = path.join(__dirname, '.auth')

setup('authenticate test users', async () => {
  if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true })

  const users = [
    { name: 'alice', email: process.env.TEST_USER_ALICE_EMAIL!, password: process.env.TEST_USER_ALICE_PASSWORD! },
    { name: 'bob',   email: process.env.TEST_USER_BOB_EMAIL!,   password: process.env.TEST_USER_BOB_PASSWORD! },
    { name: 'frank', email: process.env.TEST_USER_FRANK_EMAIL!, password: process.env.TEST_USER_FRANK_PASSWORD! },
  ]

  const browser = await chromium.launch()

  for (const u of users) {
    // Fresh context per user so sessions don't bleed into each other
    const context = await browser.newContext()
    const page = await context.newPage()

    await page.goto('http://localhost:3000/auth/login')
    await page.getByLabel('Email').fill(u.email)
    await page.getByLabel('Password').fill(u.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL(url => !url.pathname.startsWith('/auth'), { timeout: 15_000 })
    await context.storageState({ path: path.join(AUTH_DIR, `${u.name}.json`) })
    await context.close()
    console.log(`  saved session: ${u.name}`)
  }

  await browser.close()
})
