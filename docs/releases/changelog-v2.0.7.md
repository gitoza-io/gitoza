---
version: "v2.0.7"
date: "2026-12-25"
title: "Custom Fields, Team Filters & Linked Navigation"
---

Case and ticket custom fields are ordinary YAML keys, teams can share named filters, personal searches keep chip labels, and detail-panel links reveal the matching row in the tree. Releases also follows case, run, and unreleased-ticket links out to the menus that own them.

### 🚀 New Features

- **Flat custom fields** — Extra scalar frontmatter keys on cases and tickets (for example `browser: Chrome`) are editable custom fields. Nested `params:` is still read, then rewritten to the flat shape on the next save. Built-in names such as `status` cannot be used as custom-field keys.
- **`sprint` as a custom field** — `sprint` is no longer reserved. Teams can add a `sprint` custom field, and leftover `sprint:` values stay on the ticket instead of being deleted on save.
- **Team filters** — Save shared ticket and test filters as Markdown files under `.gitoza/filters/`. Open, edit, and delete them from Tickets and Test Repository. A named filter can include a description and does not need any chips.
- **Personal saved searches** — Save the current search chips and reopen them later. Labels are generated from the chips; the list can collapse and shows a count.
- **Reveal linked entities** — Opening a linked ticket, case, run, release, or wiki page from a detail panel switches to the right project, folder, or run, expands ancestors, selects the row, and scrolls it into view.
- **Show in tree** — If the current search hides the linked row, the detail stays open and a compact **Show in tree** action clears the hiding filter and reveals the row.

### ✨ Improvements

- **Releases ticket links** — From a ticket in Releases, **Tested by** opens the case in Test Repository and **Covered by runs** opens the run in Test Run. Ticket links stay in Releases when the target has a release, and open Tickets when it does not.
- **Linked run status** — Covered-by-run rows on a ticket show the same pass/fail summary used on release linked runs.
- **Safer detail autosave** — Wiki, ticket, case, and run panels write only after the form is synced to the open file, so switching pages or runs cannot save one item’s draft onto another.
- **Wiki deep links** — Opening a wiki page from a ticket while Wiki is focused on another folder keeps the requested page instead of clearing the selection.

### ⚠️ Breaking / behavior changes

- **Custom fields are top-level YAML** — After a case or ticket is saved, nested `params:` maps become ordinary keys. Tools that still expect `params:` should read both shapes until files are rewritten.
- **`sprint` is kept** — Unlike 2.0.5, saving a ticket no longer drops `sprint:`. Treat it as a custom field if you still use it.

### ⚠️ Upgrade note

No SQLite schema migration. After updating, restart the app. Open and save a case or ticket once if you want nested `params:` rewritten to flat keys. Team filters live in the repo under `.gitoza/filters/`; **Sync** shares them with the team. If a linked row is hidden by Search, use **Show in tree** instead of clearing the query by hand.
