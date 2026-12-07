# SAVINGS-001 — Savings Goal Progress Summary

**Branch:** `feature/savings-goal-progress`

## Background

Users can already set a `target` on individual savings accounts. We want a new **Savings Goal Summary** card in the Financial page that gives an at-a-glance view of progress across _all_ savings goals together.

## Acceptance Criteria

**AC1 — Aggregate progress display**
When a user has one or more savings accounts with a target set, the card shows:
- A progress bar reflecting `(total saved across goal accounts) / (total target across goal accounts)`, capped at 100 %.
- The numeric values: "£X saved of £Y total goal" and "Z% complete".
- The percentage is computed only over accounts that have a target set; savings accounts _without_ a target do not inflate the numerator.

**AC2 — Per-account breakdown sorted by progress**
Below the aggregate bar, each savings account that has a target is listed with its own progress percentage. The list is ordered by progress descending — the account closest to its goal appears first.

**AC3 — Empty state**
If the user has no savings accounts with a target set, the card displays:
> "Set a target on a savings account to track your goal progress here."

No progress bar or breakdown is shown in this state.
