// Model fallback chain for LLM calls.
//
// Primary: Gemini 2.5 Flash Lite — cheapest of the candidates, fastest first
// token, 1M context so no scraped page is ever truncated, reliable with
// Zod-schema structured output. Fallback: Mistral Small, a different provider,
// so a Google outage doesn't stall the queue. (The team is on paid AI Gateway
// credits since 2026-09-30, so per-model free-tier caps no longer apply; the
// chain is for provider resilience, not throughput.)
//
// All models here must reliably handle Zod-schema structured output. Small
// open-weight models on Groq (gpt-oss-20b, gpt-oss-120b) were tried and
// consistently failed schema validation, so they're excluded.

export const FALLBACK_MODELS: readonly string[] = [
  'google/gemini-2.5-flash-lite',
  'mistral/mistral-small',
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
