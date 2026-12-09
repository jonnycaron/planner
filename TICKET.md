# SAVINGS-001: Savings Goal Summary card

## Why
Users with several savings goals have to open each account to see how they're doing. This card gives them one at-a-glance answer: "How close am I to my goals overall?"

## Background
Users can already set a `target` on individual savings accounts. This ticket adds a Savings Goal Summary card to the Financial page that combines progress across all accounts with a target.

## Acceptance criteria

### AC1: Aggregate progress
When the user has one or more savings accounts with a target set, the card shows:
- A progress bar showing `(total saved across goal accounts) / (total target across goal accounts)`, capped at 100%.
- The values "£X saved of £Y total goal" and "Z% complete".
- **Only accounts with a target count.** Savings accounts without a target don't add to the amount saved.

*Example:* Account A has £200 towards an £800 target. Account B has £300 and no target.
→ "£200 saved of £800 total goal", **25% complete**.
*Cap example:* £1,200 saved towards a £1,000 target → bar and percentage show **100%**.

### AC2: Breakdown by account, sorted by progress
Below the aggregate bar, each savings account **with a target** is listed with its own progress percentage, ordered by progress from highest to lowest. The account closest to its goal appears first. Accounts without a target aren't listed.

*Example:* accounts at 80%, 20% and 50% → listed as 80%, 50%, 20%.

### AC3: Empty state
If the user has no savings accounts with a target, the card shows:
> "Set a target on a savings account to track your goal progress here."

No progress bar or breakdown is shown.

## Out of scope
Editing targets from the card, progress history or charts, notifications.

## Definition of done
- Every acceptance criterion, including each example above, is covered by at least one test assertion.
- Type check and build pass.
- Reviewed against this ticket, following the review guidelines in AGENTS.md.
