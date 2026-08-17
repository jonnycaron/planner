// Calls /api/review (our Vercel serverless proxy) instead of Anthropic directly.
// Reason: direct browser→api.anthropic.com requests hit CORS on iOS Safari
// and expose the API key in the client bundle. The proxy handles both.
export async function generateReview(prompt: string): Promise<string> {
  let response: Response
  try {
    response = await fetch('/api/review', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ prompt }),
      // Slightly longer than the server-side timeout so we get the server's
      // descriptive error message rather than a raw browser network failure.
      signal: AbortSignal.timeout(70_000),
    })
  } catch (e) {
    if (e instanceof Error) {
      if (e.name === 'TimeoutError' || e.name === 'AbortError') {
        throw new Error('Request timed out — check your connection and try again')
      }
      throw new Error(`Network error: ${e.message}`)
    }
    throw new Error('Network connection failed')
  }

  let json: { text?: string; error?: string }
  try {
    json = await response.json() as { text?: string; error?: string }
  } catch {
    throw new Error(`Invalid response from server (HTTP ${response.status})`)
  }

  if (!response.ok) {
    throw new Error(json.error ?? `Server error ${response.status}`)
  }

  if (!json.text) {
    throw new Error('Server returned no content')
  }

  return json.text
}
