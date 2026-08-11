# Planner Redesign — Claude Code Prompt Sequence

Feed these in one at a time, in order. Each is self-contained. Finish and verify one before starting the next. Mark a prompt ✅ DONE in this file when complete.

---

## Prompt 1 — Responsive layout foundation ✅ DONE

Refactor the Today dashboard layout. Keep the existing statistics bar fixed across the top on all screen sizes — do not change its content. Below it, keep the Work / Personal tabs. Within each tab, replace the current layout with a 3-column panel grid on desktop (roughly equal widths, each column a self-contained panel with its own header). On mobile viewports, the three columns must NOT stack into one long scroll — render them as horizontally swipeable panes (one panel per pane, with a small indicator showing the active pane). This is a mobile-first product for capture-on-the-go; it must feel native on a phone, not like a squashed desktop. For this prompt, build the layout shell with placeholder panel content only — panels get populated in later prompts. Don't change any data logic.

Verify: desktop shows 3 columns, phone shows swipeable panes, stats bar stays on top in both.

---

## Prompt 2 — Schema: rollover tracking ✅ DONE

Add rollover tracking to the tasks table in Supabase. Create a migration adding two columns: rollover_count (integer, default 0) and original_due_date (date, nullable). On task creation, original_due_date is set to the same value as the due date. Update task creation logic and TypeScript types. No rollover UI yet — schema and types only.

Verify: create a new task, confirm in Supabase that original_due_date is populated and rollover_count is 0.

---

## Prompt 3 — Work tab panels ✅ DONE

Populate the three panels on the Work tab. Panel 1: "Tasks Due" — today's work tasks, tasks-due count as the panel header stat. Panel 2: "Habits" — today's habit checklist, habits-done score in the header. Panel 3: "Clients" — client list/status view, client count in the header. Each panel header stat mirrors the corresponding number in the top statistics bar, so the top bar reads as a summary of the panels beneath. Reuse existing components and data hooks where they exist.

---

## Prompt 4 — Tomorrow preview in Tasks Due ✅ DONE

In the "Tasks Due" panel (both tabs), add a "Tomorrow" section at the bottom: tasks due tomorrow, greyed out / de-emphasised, collapsed by default with a toggle showing the count (e.g. "Tomorrow (3)"). Read-only awareness, not interactive — the purpose is to show how tomorrow is shaping up so I'm nudged to finish things today. Keep the tone gentle: informative, not alarming.

---

## Prompt 5 — One-tap rollover ✅ DONE

Add a rollover action to task rows in "Tasks Due" on both tabs: a one-tap "→ Tomorrow" action (small button, or swipe action on mobile — whichever fits the row design) that moves the due date to the next day, increments rollover_count, and leaves original_due_date untouched. No date picker here — anything beyond tomorrow is handled in the manage view. When rollover_count reaches 3+, show a subtle badge on the task (e.g. "rolled ×3") — a gentle prompt, not a warning colour.

---

## Prompt 6 — Personal tab panels (incl. relationships) ✅ DONE

Populate the three panels on the Personal tab. Panel 1: "Personal" — today's personal tasks, count in header. Panel 2: "Habits" — same component as the Work tab. Panel 3: "Relationships" — personal tasks tagged with a "relationships" category. First check whether the tasks table already has a category/tag field that supports this; if so, use it. If not, add a lightweight nullable category text field via migration and expose it in the task create/edit form as a simple picker. The Relationships panel filters personal tasks to that category, count in header. No new tables.

---

## Prompt 7 — Mobile quick-add ✅ DONE

On mobile viewports only, add a persistent floating action button (bottom-right, visible above the swipeable panes) opening a minimal quick-add form: task title, Work/Personal toggle defaulting to the current tab, due date defaulting to today, optional category picker. Two taps plus a title should be enough to capture a task. Bottom sheet, not a full-page modal. Don't show the button on desktop — desktop is for managing, mobile is for capture.
