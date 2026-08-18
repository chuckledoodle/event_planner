// Runs `fn` on each item with at most `concurrency` in flight; returns
// results in the same order as inputs. Any thrown error becomes null in the
// result slot so a single failure never sinks the batch. Errors are collected
// into `errorSink` so callers can surface them without them being silent.
//
// Both the runner (for classify calls on structured sources) and HTML-scrape
// adapters (for their per-event extract calls) use this so the pool size
// stays consistent and predictable.

export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
  errorSink?: string[],
): Promise<(R | null)[]> {
  const results = new Array<R | null>(items.length).fill(null)
  let cursor = 0
  const workers: Promise<void>[] = []
  for (let w = 0; w < Math.min(concurrency, items.length); w++) {
    workers.push((async () => {
      while (true) {
        const idx = cursor++
        if (idx >= items.length) return
        try {
          results[idx] = await fn(items[idx], idx)
        } catch (err) {
          results[idx] = null
          errorSink?.push(err instanceof Error ? err.message : String(err))
        }
      }
    })())
  }
  await Promise.all(workers)
  return results
}
