// Runs once per `npm run test:integration`: wipes any previous cast and seeds
// a fresh one. Test files read ids from .cast.json and sign in themselves.
import { writeFileSync } from 'node:fs'
import { CAST_FILE, resetCast, seedCast } from './setup'

export default async function () {
  const removed = await resetCast()
  const cast = await seedCast()
  writeFileSync(CAST_FILE, JSON.stringify(cast, null, 2))
  console.log(`[integration] cast seeded (${Object.keys(cast).length} users, ${removed} old removed)`)
}
