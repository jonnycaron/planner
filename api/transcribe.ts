/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-explicit-any */

// Transcription proxy — audio stored in Supabase Storage, path passed here.
//
// Auth: caller must supply a valid Supabase session token in the Authorization
// header.  The token is verified server-side and the path must start with
// exactly "{verified_user_id}/".  See api/_auth.ts for details.
//
// Flow:
//   1. Verify caller JWT via Supabase Auth (live call, not local decode).
//   2. Validate and sanitise path — reject "..", leading "/", traversals.
//   3. Assert path starts with "{userId}/" (ownership check).
//   4. Download from private bucket using service-role key (bypasses RLS).
//   5. Forward to Whisper as multipart/form-data with correct "file" field.
//   6. Delete storage object on success (best-effort).
//   7. Return { text }.
//
// Required Vercel env vars:
//   VITE_SUPABASE_URL          (shared with client — not secret)
//   SUPABASE_SERVICE_ROLE_KEY  (secret — never expose to client)
//   OPENAI_API_KEY
//   ALLOWED_USER_IDS           (optional, see _auth.ts)
//
// Note: VITE_ANTHROPIC_API_KEY in review.ts / synthesize.ts should be renamed
// to ANTHROPIC_API_KEY (without VITE_ prefix) to prevent accidental client
// bundle injection if the var ever ends up in a .env file.

import { AuthError, verifyRequest, sendAuthError } from './_auth.js'

const WHISPER_URL = 'https://api.openai.com/v1/audio/transcriptions'
const MAX_BYTES   = 25 * 1024 * 1024   // Whisper hard limit
const TIMEOUT_MS  = 120_000

function send(res: any, status: number, body: Record<string, unknown>) {
  res.status(status).json(body)
}

// Validate the storage path: no traversals, no leading slash, must be a plain
// relative path of the form "{segment}/{...}".
function isPathSafe(p: string): boolean {
  if (p.startsWith('/'))           return false  // leading slash
  if (p.includes('..'))            return false  // directory traversal
  if (p.includes('\0'))            return false  // null byte
  if (!/^[a-zA-Z0-9_\-./]+$/.test(p)) return false  // unexpected characters
  return true
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return send(res, 405, { error: 'Method not allowed' })
  }

  // ── Auth ──────────────────────────────────────────────────────────────────
  let userId: string
  try {
    userId = await verifyRequest(req)
  } catch (err) {
    if (err instanceof AuthError) return sendAuthError(res, err)
    return send(res, 500, { error: 'Auth check failed unexpectedly' })
  }

  // ── Env ───────────────────────────────────────────────────────────────────
  const supabaseUrl = process.env.VITE_SUPABASE_URL!   // presence checked in verifyRequest
  const serviceKey  = process.env.SUPABASE_SERVICE_ROLE_KEY!
  const openAiKey   = process.env.OPENAI_API_KEY
  if (!openAiKey) return send(res, 500, { error: 'OPENAI_API_KEY not configured on server' })

  // ── Path validation ───────────────────────────────────────────────────────
  const body = req.body as { path?: string }
  if (!body?.path || typeof body.path !== 'string') {
    return send(res, 400, { error: 'Request body must be JSON { path: string }' })
  }
  const rawPath = body.path.trim()

  if (!isPathSafe(rawPath)) {
    return send(res, 400, { error: 'Invalid path' })
  }

  // Ownership: path must be exactly "{userId}/..." — first segment must equal
  // the verified user's ID.  No exceptions.
  const firstSegment = rawPath.split('/')[0]
  if (firstSegment !== userId) {
    return send(res, 403, { error: 'Path does not belong to the authenticated user' })
  }

  const storagePath = rawPath  // already validated, no leading slash

  // ── Download from Supabase Storage (service-role key bypasses RLS) ────────
  const storageUrl = `${supabaseUrl}/storage/v1/object/voice-recordings/${storagePath}`
  let audioBuffer: ArrayBuffer
  try {
    const dlRes = await fetch(storageUrl, {
      headers: {
        'Authorization': `Bearer ${serviceKey}`,
        'apikey': serviceKey,
      },
      signal: AbortSignal.timeout(60_000),
    })
    if (!dlRes.ok) {
      const detail = await dlRes.text().catch(() => '')
      if (dlRes.status === 404) {
        return send(res, 404, { error: 'Audio file not found — it may have already been deleted.' })
      }
      return send(res, 502, { error: `Storage download failed (HTTP ${dlRes.status}): ${detail.slice(0, 200)}` })
    }
    audioBuffer = await dlRes.arrayBuffer()
  } catch (e) {
    const isTimeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    return send(res, 504, {
      error: isTimeout
        ? 'Timed out downloading audio from storage.'
        : `Failed to download audio: ${e instanceof Error ? e.message : String(e)}`,
    })
  }

  if (audioBuffer.byteLength > MAX_BYTES) {
    return send(res, 413, {
      error: `Audio file too large (${(audioBuffer.byteLength / 1024 / 1024).toFixed(1)} MB). Maximum is 25 MB.`,
    })
  }

  // ── MIME type from extension ───────────────────────────────────────────────
  const ext = storagePath.split('.').pop()?.toLowerCase() ?? 'm4a'
  const mimeMap: Record<string, string> = {
    'm4a': 'audio/mp4', 'mp4': 'audio/mp4',
    'webm': 'audio/webm', 'ogg': 'audio/ogg',
    'wav': 'audio/wav', 'mp3': 'audio/mpeg',
  }
  const mimeType = mimeMap[ext] ?? 'audio/mp4'

  // ── Forward to Whisper ─────────────────────────────────────────────────────
  const form = new FormData()
  form.append('file', new Blob([audioBuffer], { type: mimeType }), `audio.${ext}`)
  form.append('model', 'whisper-1')

  let whisperRes: Response
  try {
    whisperRes = await fetch(WHISPER_URL, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${openAiKey}` },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (e) {
    const isTimeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    return send(res, 504, {
      error: isTimeout
        ? 'Transcription timed out — the recording may be too long. Try a shorter clip.'
        : `Network error reaching OpenAI: ${e instanceof Error ? e.message : 'unknown'}`,
    })
  }

  if (!whisperRes.ok) {
    let detail = `HTTP ${whisperRes.status}`
    try {
      const j = await whisperRes.json() as { error?: { message?: string } }
      detail = j?.error?.message ?? detail
    } catch { /* ignore */ }

    const status = whisperRes.status
    let userMsg: string
    if (status === 401)      userMsg = 'OpenAI API key is invalid or revoked — check Vercel env vars'
    else if (status === 429) userMsg = 'OpenAI rate limited — wait a moment and try again'
    else                     userMsg = `Transcription error (${status}): ${detail}`

    return send(res, 502, { error: userMsg })
  }

  let text: string
  try {
    const data = await whisperRes.json() as { text?: string }
    if (data.text == null) throw new Error('No text field in Whisper response')
    text = data.text
  } catch (e) {
    return send(res, 502, {
      error: `Unexpected Whisper response: ${e instanceof Error ? e.message : 'unknown'}`,
    })
  }

  // ── Clean up storage object (best-effort) ─────────────────────────────────
  fetch(storageUrl, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${serviceKey}`, 'apikey': serviceKey },
  }).catch(() => { /* best-effort */ })

  return send(res, 200, { text })
}
