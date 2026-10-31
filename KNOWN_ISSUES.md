# Known Issues

Minor issues logged here for future attention. None are blocking.

---

## UTC date vs. local day-of-week mismatch around midnight (BST)

**File:** `src/pages/Today.tsx`, lines 10 and 11

**Symptom:** In BST (UTC+1), between 00:00 and 01:00 local time, the app is split:
- `TODAY` (used to query habit_logs and mark completions) = `new Date().toISOString().split('T')[0]` — this is the **UTC date**, which is still the previous calendar day during that hour.
- `TODAY_JS_DOW` (used to decide which habits to show) = `new Date().getDay()` — this is the **local day-of-week**, which has already flipped to the new day at midnight.

**Effect:** For that one-hour window, the habit panel would show today's habits (correct day-of-week filter) but any completions would be logged against yesterday's date. The mismatch closes at 01:00 local when UTC catches up.

**Impact:** Very narrow (1 hour/night, BST only, roughly April–October), and only if the user is actively completing habits past midnight. No data corruption — the log row just gets yesterday's date stamp.

**Potential fix:** Compute `TODAY` using local midnight rather than UTC — e.g. `new Date().toLocaleDateString('en-CA')` (returns `YYYY-MM-DD` in local time) — and keep `TODAY_JS_DOW` as `getDay()`. Both would then reflect the same local calendar day.
