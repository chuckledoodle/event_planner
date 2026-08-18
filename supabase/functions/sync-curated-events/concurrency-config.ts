// Shared LLM concurrency limit used by both the runner (for classify calls)
// and HTML-scrape adapters (for extract calls). Held very low while on the
// Vercel AI Gateway free tier (~5-10 RPM per model, SDK retries multiply
// the burst). Bump this once paid credits are in place.
export const LLM_CONCURRENCY = 1
