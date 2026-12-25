# Changelog

Release notes for **Gitoza**. Each stable or RC tag can have a matching file under [`docs/releases/`](docs/releases/).

## Unreleased

- **Flat custom fields** — Case and ticket custom fields are ordinary top-level YAML keys (for example `browser: Chrome`). Extra scalar frontmatter keys show up as editable custom fields. Nested `params:` is still read, then rewritten to the flat shape on the next save. Built-in names such as `status` cannot be used as custom-field keys.
- **`sprint` as a custom field** — `sprint` is no longer a reserved ticket key. Teams can add a `sprint` custom field. Leftover `sprint:` values are kept as custom fields instead of being deleted on save.

| Version | Date | Title |
|---------|------|-------|
| [v1.0.4](docs/releases/changelog-v1.0.4.md) | 2026-06-23 | Background Repo Indexing |
| [v1.0.3](docs/releases/changelog-v1.0.3.md) | 2026-06-22 | Archiving, Custom Fields & Assignees |
| [v1.0.2](docs/releases/changelog-v1.0.2.md) | 2026-06-18 | Windows Installer Branding & Manual Updates |
| [v1.0.1](docs/releases/changelog-v1.0.1.md) | 2026-06-18 | Test Run & UI Refinements |
| [v1.0.0](docs/releases/changelog-v1.0.0.md) | 2026-06-18 | Initial Release |

For how releases are built and published, see [`docs/arch/release_build/README.md`](docs/arch/release_build/README.md).
