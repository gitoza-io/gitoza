---
version: "v2.0.3"
date: "2026-11-30"
title: "Local JUnit Results & Search Consistency"
---

Browse JUnit XML from a local folder under **Test Results**, try the handbook demo without SSH setup, and keep case lists visible when Search is open with no filters — including Test Repository.

### 🚀 New Features

- **Local JUnit results** — Open a folder of JUnit XML reports and browse folders → files → suites → cases without Storage Sync. Sidebar label is **Test Results** (CI upload remains optional).
- **JUnit file report** — Expandable case details and filtering for a selected report file.

### ✨ Improvements

- **Handbook demo over HTTPS** — **Use Gitoza handbook demo** switches to HTTPS and fills the public clone URL (no token). Switching back to SSH clears a mismatched HTTPS URL from the field.
- **Search with no filters** — Opening Search (or clearing all chips) keeps the full browse list in Test Repository, matching Test Run, Review, Wiki, and Tickets.
- **TreeQuerySearchBar** — Review, Wiki, and Test Run use the same in-sidebar search bar pattern.
- **Help** — Link to star the GitHub repository from Help.
- **Dependencies** — Updater and related package bumps for security and compatibility.

### ⚠️ Upgrade note

No data migration. Restart the app after updating so the Test Results / JUnit APIs load. Storage Sync is unchanged and still optional for CI-published artifacts.
