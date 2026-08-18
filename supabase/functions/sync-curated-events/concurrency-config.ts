// Shared LLM concurrency limit used by the processor. Under the queue
// architecture we can be more aggressive than the old inline pipeline —
// rate-limited events get deferred, not dropped, so occasional 429s are
// cheap. If Vercel AI Gateway credits are added and per-model RPM caps
// go away, bump this to ~8 and cap CLAIM_LIMIT accordingly.
export const LLM_CONCURRENCY = 3

// Max number of pending queue rows the processor claims per invocation.
// Sized so `CLAIM_LIMIT × avg-LLM-latency / LLM_CONCURRENCY` stays
// comfortably under the 150s Edge Function wall-clock cap.
// 15 events × ~3s each / 3 workers = ~15s per run.
export const CLAIM_LIMIT = 15
