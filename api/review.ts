/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-explicit-any */

// AI review proxy — proxies prompts to Anthropic Claude.
// Auth: caller must supply a valid Supabase session token.  See _auth.ts.
//
// Note: VITE_ANTHROPIC_API_KEY should be renamed to ANTHROPIC_API_KEY (without
// the VITE_ prefix) to prevent accidental client bundle injection if it ever
// ends up in a .env file.  Rename in Vercel dashboard and update this file when
// convenient.

import { AuthError, verifyRequest, sendAuthError } from './_auth.js'

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const TIMEOUT_MS    = 60_000

function send(res: any, status: number, body: Record<string, unknown>) {
  res.status(status).json(body)
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return send(res, 405, { error: 'Method not allowed' })
  }

  // ── Auth ──────────────────────────────────────────────────────────────────
  try {
    await verifyRequest(req)
  } catch (err) {
    if (err instanceof AuthError) return sendAuthError(res, err)
    return send(res, 500, { error: 'Auth check failed unexpectedly' })
  }

  // ── Request ───────────────────────────────────────────────────────────────
  const prompt: unknown = req.body?.prompt
  if (!prompt || typeof prompt !== 'string') {
    return send(res, 400, { error: 'prompt field is required' })
  }

  const apiKey = process.env.VITE_ANTHROPIC_API_KEY
  if (!apiKey) {
    return send(res, 500, { error: 'VITE_ANTHROPIC_API_KEY not configured on server' })
  }

  let anthropicRes: Response
  try {
    anthropicRes = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'Content-Type':      'application/json',
        'x-api-key':         apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model:      'claude-sonnet-4-6',
        max_tokens: 1500,
        messages:   [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (e) {
    const isTimeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    return send(res, 504, {
      error: isTimeout
        ? 'Request timed out — try a shorter time range or click Regenerate'
        : `Network error reaching Anthropic: ${e instanceof Error ? e.message : 'unknown'}`,
    })
  }

  if (!anthropicRes.ok) {
    let detail = `HTTP ${anthropicRes.status}`
    try {
      const j = await anthropicRes.json() as { error?: { message?: string } }
      detail = j?.error?.message ?? detail
    } catch { /* ignore */ }

    const status = anthropicRes.status
    let userMsg: string
    if (status === 401)      userMsg = 'API key is invalid or revoked — check Vercel env vars'
    else if (status === 429) userMsg = 'Rate limited by Anthropic — wait a moment then try again'
    else if (status === 529) userMsg = 'Anthropic is overloaded — try again in a few seconds'
    else                     userMsg = `Anthropic API error (${status}): ${detail}`

    return send(res, 502, { error: userMsg })
  }

  try {
    const data = await anthropicRes.json() as { content?: { type: string; text: string }[] }
    const text = data.content?.find(b => b.type === 'text')?.text
    if (!text) throw new Error('No text block in Anthropic response')
    return send(res, 200, { text })
  } catch (e) {
    return send(res, 502, {
      error: `Unexpected Anthropic response: ${e instanceof Error ? e.message : 'unknown'}`,
    })
  }
}
