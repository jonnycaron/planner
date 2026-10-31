/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-explicit-any */

// Shared auth helper for all /api/* routes.
//
// Usage:
//   import { verifyRequest, AuthError } from './_auth'
//   const userId = await verifyRequest(req)   // throws AuthError on failure
//
// The _ prefix keeps Vercel from exposing this file as an API route.
//
// Token verification uses supabase.auth.getUser(token) — a live server-side
// call to the Supabase Auth API — rather than just decoding the JWT locally.
// This means revoked sessions (signed-out users) are rejected correctly.
//
// If ALLOWED_USER_IDS is set (comma-separated Supabase user IDs), any
// authenticated user not on that list receives 403.  Set it to your own
// Supabase user ID to lock the app to a single user.
//
// Required env vars:
//   VITE_SUPABASE_URL        (shared with client — not secret)
//   SUPABASE_SERVICE_ROLE_KEY (secret — never expose to client)
//   ALLOWED_USER_IDS          (optional — comma-separated UUIDs)

import { createClient } from '@supabase/supabase-js'

export class AuthError extends Error {
  constructor(public readonly status: 401 | 403, message: string) {
    super(message)
    this.name = 'AuthError'
  }
}

export async function verifyRequest(req: any): Promise<string> {
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const serviceKey  = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceKey) {
    throw new AuthError(401, 'Server misconfigured — missing Supabase env vars')
  }

  // Extract the Bearer token from the Authorization header.
  const authHeader = (req.headers?.['authorization'] ?? '') as string
  if (!authHeader.startsWith('Bearer ')) {
    throw new AuthError(401, 'Missing or malformed Authorization header — please sign in')
  }
  const token = authHeader.slice(7).trim()
  if (!token) {
    throw new AuthError(401, 'Empty token — please sign in')
  }

  // Verify by calling Supabase Auth (live network call, not local JWT decode).
  // The admin client uses the service-role key as the apikey so it can reach
  // /auth/v1/user; the user's token is passed as the Bearer credential for that
  // request.  Supabase validates the token server-side and returns the user.
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: { user }, error } = await admin.auth.getUser(token)

  if (error || !user?.id) {
    throw new AuthError(401, 'Session is invalid or expired — please sign in again')
  }

  // Optional single-user allowlist.
  const allowed = process.env.ALLOWED_USER_IDS
  if (allowed) {
    const ids = allowed.split(',').map(s => s.trim()).filter(Boolean)
    if (!ids.includes(user.id)) {
      throw new AuthError(403, 'Access denied')
    }
  }

  return user.id
}

// Convenience: write a 401 or 403 response from an AuthError.
export function sendAuthError(res: any, err: AuthError) {
  res.status(err.status).json({ error: err.message })
}
