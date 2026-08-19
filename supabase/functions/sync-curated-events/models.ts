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
// on directly. Used by the processor to decide whether to defer-and-retry a
// row (transient) vs fail it permanently.
const RATE_LIMIT_SIGNAL = 'rate-limited'

export function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.toLowerCase().includes(RATE_LIMIT_SIGNAL)
}

// Errors that mean "this particular model won't serve us right now" — either
// rate-limited OR free-tier-gated ("Free tier users do not have access to this
// model"). Both should fall through to the NEXT model in the chain rather than
// aborting classification. (The gated error does not contain "rate-limited",
// so without this the loop used to give up on the first gated model even when
// a later model in the chain was accessible.)
const RETRYABLE_MODEL_SIGNALS = ['rate-limited', 'rate limit', 'do not have access', 'does not have access']

export function isRetryableModelError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase()
  return RETRYABLE_MODEL_SIGNALS.some((s) => msg.includes(s))
}
