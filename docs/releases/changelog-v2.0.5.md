---
version: "v2.0.5"
date: "2026-12-14"
title: "Test Results Navigation, Always-Editable Details & Smarter Sync"
---

Richer **Test Results** browsing (path bar, folder focus, HTML reports, in-panel find), always-editable detail panels with compact metadata, ticket tree assignee/status overview for standups, comment auto-merge on Sync, and removal of the legacy ticket `sprint` field.

### 🚀 New Features

- **Test Results path bar** — Set the local results root with an absolute path, browse for a folder, and reuse recent paths.
- **Folder navigation in results** — Double-click into folders, back to parent, and clearer loading/empty states while browsing JUnit trees.
- **HTML reports in Test Results** — Browse HTML files next to JUnit XML; toggle HTML visibility; open local HTML safely under the results root.
- **In-panel find (Ctrl/Cmd+F)** — Search and highlight text inside the JUnit file report panel (next/previous matches).
- **Storage Sync from Test Results** — Open Storage Sync settings from Automation when import needs a configured store.
- **Comment auto-merge on Sync** — Concurrent comment adds on tickets, cases, and run files (`head.md` / nested `cases.md`) merge automatically when only comments diverge; identical comments skip a false conflict. Other overlapping edits still pause for Keep mine / Keep shared.
- **German README** — [`README.de.md`](../../README.de.md) with EN/DE links; Windows SmartScreen note under Download on both READMEs.

### ✨ Improvements

- **Always-editable detail panels** — Case/ticket (and related) detail no longer requires a separate edit/view mode; metadata uses display-first chips and a **More fields** reveal; titles use plain inline editing with autosave.
- **Markdown toolbar** — Single-click flavor switch; case templates live under a **More tools** menu; spellcheck disabled in editors; list markers less likely to clip when zoomed.
- **Ticket tree standup chrome** — Assignee chip and status icon on Tickets/Releases rows for overview. Status is **display-only** in the tree; change status in the ticket detail panel.
- **Ticket sorting** — Sort Tickets/Releases lists by recently updated or assignee (assignee mode uses attention order for status as a secondary key).
- **CI upload paths** — Standard layout no longer requires a `{date}` segment (`{repo_slug}/test_results/{pipeline}/{build_id}/junit.xml`); empty-state guidance for Test Results when nothing is imported yet.
- **App close guard** — More reliable close handling so autosave/modals are not interrupted by duplicate close attempts (helps Windows).
- **Canonical front matter** — Managed YAML keys keep a stable order on write; legacy ticket `sprint:` is dropped on the next save (use a release named like `sprint-11` if you need sprint planning).

### ⚠️ Breaking / behavior changes

- **Ticket `sprint` field removed** — No Sprint control in the UI, search, or API. Existing `sprint:` keys in ticket YAML are removed when the ticket is saved. Plan sprints via **releases** instead.
- **Tree status not editable** — Status icons in the ticket tree are overview-only; edit status in the detail panel.

### ⚠️ Upgrade note

No SQLite schema migration. After updating, restart the app. If you relied on ticket `sprint` in YAML or filters, move that planning to releases and save tickets once to clear leftover `sprint:` keys. Re-check CI upload docs if your pipelines still inject a `{date}` folder segment—both old and new layouts are understood where possible, but new snippets omit `{date}`.
    