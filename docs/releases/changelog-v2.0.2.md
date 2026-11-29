---
version: "v2.0.2"
date: "2026-10-20"
title: "Auto Case IDs & Conflict Choice Clarity"
---

New test cases get stable auto-minted IDs (`TC-{prefix}-{6}`) from each project’s `case_prefix`, with repo-wide uniqueness across cases and tickets. Conflict resolve choices are equal-sized cards, and `.project.md` is no longer shown as a case in the Test Repository.

### 🚀 New Features

- **Auto case IDs** — Creating a case (UI or CSV with a blank Case ID) mints `TC-{case_prefix}-{6}`. Prefix lives in `.gitoza/test/cases/<project>/.project.md` and is allocated on first create, like ticket prefixes.
- **Repo-wide ID uniqueness** — Case and ticket stems cannot collide in the same repository (DB and disk).

### ✨ Improvements

- **Immutable case IDs** — Case rename is removed from the UI and API; move and folder rename still work. Case ID is the filename stem.
- **Modify/delete conflict choices** — Keep mine, Keep both (when applicable), and Keep shared are peer ChoiceCards; Keep mine stays the default selection.
- **Project meta hidden from cases** — `.project.md` under case projects is skipped by indexing and discovery so it does not appear in the Test Repository tree.

### ⚠️ Upgrade note

Existing case files keep their current stems. New cases use the `TC-…` format. After upgrading, **Refresh** the workspace (or Force Full Reindex) if a `.project.md` still appears as a case from an older index. No forced rename of existing cases.
