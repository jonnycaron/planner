/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-explicit-any */

// Philosophy synthesis proxy — proxies to Anthropic Claude.
// Auth: caller must supply a valid Supabase session token.  See _auth.ts.
//
// Note: VITE_ANTHROPIC_API_KEY should be renamed to ANTHROPIC_API_KEY (without
// the VITE_ prefix) to prevent accidental client bundle injection if it ever
// ends up in a .env file.

import { AuthError, verifyRequest, sendAuthError } from './_auth.js'

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const TIMEOUT_MS    = 90_000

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
  const { currentDraft, reflections } = req.body ?? {}
  if (!currentDraft || typeof currentDraft !== 'string') {
    return send(res, 400, { error: 'currentDraft field is required' })
  }
  if (!Array.isArray(reflections) || reflections.length === 0) {
    return send(res, 400, { error: 'reflections array is required' })
  }

  const apiKey = process.env.VITE_ANTHROPIC_API_KEY
  if (!apiKey) {
    return send(res, 500, { error: 'VITE_ANTHROPIC_API_KEY not configured on server' })
  }

  const reflectionText = (reflections as Array<{ date: string; content: string }>)
    .map((r, i) => `[${i + 1}] ${r.date}\n${r.content}`)
    .join('\n\n')

  const prompt = `You are helping the user refine their personal philosophy document.

CURRENT DRAFT:
<current_draft>
${currentDraft}
</current_draft>

NEW REFLECTIONS (written since the last version):
${reflectionText}

TASK:
Based on the reflections above, propose an updated version of the philosophy document.

Guidelines:
- Preserve the user's voice and wording wherever it still fits
- Integrate new themes or insights from the reflections naturally
- Do not invent beliefs the user hasn't expressed
- Keep the document's existing structure unless the reflections clearly call for a change
- If a section doesn't need updating, keep it exactly as written

Return your response in this exact format — nothing before or after:

<proposed_draft>
[The complete proposed updated document — full text, not a diff]
</proposed_draft>

<changes>
[3–6 bullet points summarising what changed and why, based on the reflections. Do not write this into the document.]
</changes>`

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
        max_tokens: 3000,
        messages:   [{ role: 'user', content: prompt }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (e) {
    const isTimeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    return send(res, 504, {
      error: isTimeout
        ? 'Request timed out — try fewer reflections and try again'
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
    if (status === 401)      userMsg = 'API key is invalid or revoked'
    else if (status === 429) userMsg = 'Rate limited by Anthropic — wait a moment and try again'
    else if (status === 529) userMsg = 'Anthropic is overloaded — try again in a few seconds'
    else                     userMsg = `Anthropic API error (${status}): ${detail}`

    return send(res, 502, { error: userMsg })
  }

  try {
    const data = await anthropicRes.json() as { content?: { type: string; text: string }[] }
    const text = data.content?.find(b => b.type === 'text')?.text
    if (!text) throw new Error('No text block in Anthropic response')

    const draftMatch   = text.match(/<proposed_draft>([\s\S]*?)<\/proposed_draft>/)
    const changesMatch = text.match(/<changes>([\s\S]*?)<\/changes>/)
    const draft   = draftMatch?.[1]?.trim()
    const changes = changesMatch?.[1]?.trim()

    if (!draft) throw new Error('Model did not return a proposed_draft block')

    return send(res, 200, { draft, changes: changes ?? '' })
  } catch (e) {
    return send(res, 502, {
      error: `Unexpected response: ${e instanceof Error ? e.message : 'unknown'}`,
    })
  }
}
