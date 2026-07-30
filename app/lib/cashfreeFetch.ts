// app/lib/cashfreeFetch.ts
//
// Cashfree's sandbox API sits behind CloudFront, and Node's undici fetch
// occasionally hits ECONNRESET when it reuses a pooled keep-alive socket
// the edge has already closed — a well-known transient failure mode, not a
// real outage. Retry a couple of times on transport-level errors only;
// never retry once we actually got an HTTP response (even a 4xx/5xx),
// since that's a real answer, not a dropped connection.

const RETRYABLE_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE'])

function isRetryableError(err: unknown): boolean {
  const cause = (err as { cause?: { code?: string } })?.cause
  const code = cause?.code ?? (err as { code?: string })?.code
  return typeof code === 'string' && RETRYABLE_CODES.has(code)
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export async function cashfreeFetch(url: string, init: RequestInit, maxRetries = 2): Promise<Response> {
  let lastError: unknown
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fetch(url, { ...init, cache: 'no-store' })
    } catch (err) {
      lastError = err
      if (!isRetryableError(err) || attempt === maxRetries) throw err
      console.warn(`Cashfree fetch attempt ${attempt + 1} failed with a transient network error, retrying...`)
      await sleep(300 * (attempt + 1))
    }
  }
  throw lastError
}
