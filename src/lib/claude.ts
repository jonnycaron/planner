// All AI calls go through Vercel serverless proxies (/api/*) to avoid CORS on iOS
// Safari and to keep the Anthropic API key out of the client bundle.
//
// Every request sends a fresh Supabase session token in the Authorization header
// so the server can verify the caller without relying on stale state.

import { supabase } from './supabase'

async function getAuthHeader(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession()
  return session?.access_token ? `Bearer ${session.access_token}` : null
}

export class SessionExpiredError extends Error {
  constructor() { super('Session expired — please sign in again'); this.name = 'SessionExpiredError' }
}

export async function generateSynthesis(
  currentDraft: string,
  reflections: Array<{ date: string; content: string }>
): Promise<{ draft: string; changes: string }> {
  const auth = await getAuthHeader()

  let response: Response
  try {
    response = await fetch('/api/synthesize', {
      method:  'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(auth ? { 'Authorization': auth } : {}),
      },
      body:    JSON.stringify({ currentDraft, reflections }),
      signal:  AbortSignal.timeout(95_000),
    })
  } catch (e) {
    if (e instanceof Error) {
      if (e.name === 'TimeoutError' || e.name === 'AbortError') {
        throw new Error('Request timed out — try fewer reflections and try again')
      }
      throw new Error(`Network error: ${e.message}`)
    }
    throw new Error('Network connection failed')
  }

  if (response.status === 401) throw new SessionExpiredError()

  let json: { draft?: string; changes?: string; error?: string }
  try {
    json = await response.json() as { draft?: string; changes?: string; error?: string }
  } catch {
    throw new Error(`Invalid response from server (HTTP ${response.status})`)
  }

  if (!response.ok) throw new Error(json.error ?? `Server error ${response.status}`)
  if (!json.draft)  throw new Error('Server returned no draft')

  return { draft: json.draft, changes: json.changes ?? '' }
}

export async function generateReview(prompt: string): Promise<string> {
  const auth = await getAuthHeader()

  let response: Response
  try {
    response = await fetch('/api/review', {
      method:  'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(auth ? { 'Authorization': auth } : {}),
      },
      body:    JSON.stringify({ prompt }),
      signal:  AbortSignal.timeout(70_000),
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

  if (response.status === 401) throw new SessionExpiredError()

  let json: { text?: string; error?: string }
  try {
    json = await response.json() as { text?: string; error?: string }
  } catch {
    throw new Error(`Invalid response from server (HTTP ${response.status})`)
  }

  if (!response.ok) throw new Error(json.error ?? `Server error ${response.status}`)
  if (!json.text)   throw new Error('Server returned no content')

  return json.text
}
