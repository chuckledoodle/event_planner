// Model fallback chain for LLM calls.
//
// Vercel AI Gateway enforces per-model rate limits on the free tier. Cycling
// across models with separate underlying providers (Mistral, Google, DeepSeek)
// effectively multiplies our throughput without paying — if the first is
// capped for this minute, the second still has headroom.
//
// All models here must reliably handle Zod-schema structured output. Small
// open-weight models on Groq (gpt-oss-20b, gpt-oss-120b) were tried and
// consistently failed schema validation, so they're excluded.
//
// Once we have paid AI Gateway credits, this can shrink to a single cheap
// model and the loop in classify.ts / extract.ts becomes a no-op.

export const FALLBACK_MODELS: readonly string[] = [
  'mistral/mistral-small',
  'google/gemini-2.5-flash-lite',
  'deepseek/deepseek-v3.2',
]

// Vercel AI Gateway's free-tier rate-limit message is stable enough to match
// on directly. Any error containing this substring means we should try the
// next model rather than fail outright.
const RATE_LIMIT_SIGNAL = 'rate-limited'

export function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.toLowerCase().includes(RATE_LIMIT_SIGNAL)
}
