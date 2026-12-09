# AGENTS.md: Planner

## Project
Personal planning web app. React + Vite + TypeScript front end, Supabase (Postgres, auth, row-level security) back end, deployed on Vercel.

## Commands
- Install: `npm install`
- Test: `npm test`
- Type check: `npx tsc -b`
- Build: `npm run build`

## Conventions
- Business logic lives in `src/utils/` as pure functions, each with unit tests. Components stay presentational.
- Percentages are returned as fractions (0–1) and only formatted in the UI.
- Database changes go through `supabase/migrations/` only, never ad hoc.

## Review guidelines
- **Source of truth:** the ticket linked in the PR description. Review against its acceptance criteria, not just the diff.
- **Trace every criterion:** for each acceptance criterion, cite the implementation (file:line) and the exact test assertion that verifies it. If no assertion verifies it, say so explicitly.
- **Rate the risk:** low / medium / high. High = Supabase migrations, row-level security policies, auth, or any financial figure shown to users.
- **Every finding:** severity (P0/P1/P2), the user impact in one sentence, and whether it blocks the merge.
- **Make it checkable:** give one concrete example (inputs → expected vs actual) a reviewer can verify by hand.
- **Be honest about limits:** end with "Not checked" and list what you didn't verify (e.g. tests not executed, rendering, concurrency).
- **Read-only:** don't change code during review. Propose the fix and the missing assertion instead.
