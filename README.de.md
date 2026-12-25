# Gitoza

[English](README.md) | Deutsch

**Gitoza** ist eine local-first Desktop-App für **Testmanagement** und **Aufgabenverwaltung als Dateien in Git** (Task-as-Code + Test-as-Code). Alles liegt als Markdown im Repository—mit YAML-Frontmatter für Metadaten—die App läuft auf Ihrem Rechner, ohne zentrale Cloud-Datenbank für diese Daten.

![Gitoza — Testfälle in einer Suite ausführen mit Case-Vorschau](https://assets.gitoza.com/demos/readme-test-run-suite.gif)

Gebaut für QA- und Engineering-Teams, die Planung und Verifikation im selben Git-Workflow wollen, mit Tickets verknüpft zu Cases und Runs. Teams teilen Arbeit auf dem Branch `gitoza`: **Sync** tippen, Änderungen wie einen IDE-Diff prüfen, dann bestätigen. Git fetch, rebase und push laufen im Hintergrund—kein Git-Wissen nötig. Bei überlappenden Edits pausiert die App für **Keep mine** (Meine behalten) / **Keep shared version** (Geteilte Version behalten).

## Download

- **Installer (empfohlen):** [gitoza.com](https://gitoza.com) — Windows-, macOS- und Linux-Builds über das offizielle CDN.
- **GitHub Releases:** Stabile Tags veröffentlichen dieselben Installer auch auf [GitHub Releases](https://github.com/gitoza-io/gitoza/releases) (RC-Builds erscheinen dort nicht).
- **Quellcode:** dieses Repository (siehe [Aus dem Quellcode bauen](#aus-dem-quellcode-bauen) unten).

**Windows:** Microsoft SmartScreen kann warnen, dass die App unbekannt ist. Wählen Sie **Weitere Informationen** → **Trotzdem ausführen**. Installer von [gitoza.com](https://gitoza.com) und GitHub Releases sind die offiziellen Builds.

## Tickets, Wiki und Tests verknüpfen

Tickets, Wiki-Seiten und Testfälle bleiben in einem Git-Workflow verbunden—einen Case öffnen, zu verknüpfter Arbeit springen und Planung neben der Verifikation halten.

![Gitoza — Tickets, Wiki und Tests miteinander verknüpft](https://assets.gitoza.com/demos/readme-hero.gif)

## Tickets und Cases mit KI erzeugen

Kopieren Sie den Workspace-Pfad aus Gitoza, öffnen Sie das Repo in einem KI-Coding-Agenten und erzeugen Sie Tickets und Testfälle aus Ihrem Code.

![Tickets und Testfälle mit einem KI-Agenten aus einem Gitoza-Workspace erzeugen](https://assets.gitoza.com/demos/ai-generate-tickets.gif)

[Auf YouTube ansehen](https://www.youtube.com/watch?v=UZwE5e0RM-A)

## Erste Schritte

1. Von [gitoza.com](https://gitoza.com) installieren und die App öffnen.
2. Ein Git-Remote verbinden (das Repository Ihres Teams).
3. Tickets, Wiki-Seiten, Testfälle und Testläufe in der UI anlegen oder bearbeiten.
4. **Sync** tippen, die Changelist wie einen IDE-Diff prüfen, dann bestätigen.
5. Wenn jemand dieselben Einträge geändert hat, **Keep mine** (Meine behalten) oder **Keep shared version** (Geteilte Version behalten) wählen und fortfahren.

Alles, was Sie bearbeiten, wird als Markdown-Dateien in Ihrem Repository gespeichert (YAML-Frontmatter für strukturierte Felder). Sync veröffentlicht diese Änderungen für Ihr Team.

## Was Sie tun können

- **Tickets / Releases** — Arbeit tracken, Tickets mit Testfällen und Runs verknüpfen, Releases pro Projekt verwalten
- **Library (Wiki)** — Team-Dokumentation in verschachtelten Ordnern
- **Test Repository** — Cases durchsuchen und bearbeiten (eine Datei pro Case), Auto-Save, Review/Approve-Workflow
- **Test Run** — Cases manuell ausführen und Ergebnisse erfassen
- **Test Automation** — Optionale CI-JUnit-Ergebnisse über Storage Sync
- **Team sync** — Arbeit mit Kollegen teilen über **Sync** → prüfen → bestätigen (Git läuft im Hintergrund)
- **Conflict review** — Bei überlappenden Edits **Keep mine** oder **Keep shared version** wählen—kein manuelles Merge nötig
- **Dashboard & Suche** — Projektübersicht und Filter
- **Import / Export** — CSV-Import sowie Case-/Run-Export aus der App

## Team-Sync

Sie müssen Git nicht selbst bedienen. **Sync** tippen, die Changelist wie einen IDE-Diff prüfen, dann bestätigen. Die App veröffentlicht im Hintergrund auf den Branch `gitoza`.

Wenn jemand dieselben Einträge geändert hat, pausiert Sync zur Prüfung. Pro Überlappung **Keep mine** (Meine behalten) oder **Keep shared version** (Geteilte Version behalten) wählen; andere Konfliktarten (Löschen/Verschieben, Umbenennen) haben passende Optionen in der App. **Continue** schließt das Publish ab; **Cancel** verwirft den laufenden Sync.

Wird Sync unterbrochen (Absturz oder Neustart), rollt die App zurück, damit der Workspace nicht halb fertig bleibt.

```mermaid
flowchart LR
  Sync[Sync] --> Review["Review changelist"]
  Review --> Confirm[Confirm]
  Confirm --> Publish["Publish in background"]
  Publish -->|ok| Done[Done]
  Publish -->|conflicts| UI["Keep mine / Keep shared"]
  UI --> Continue[Continue]
  Continue --> Done
```

## Wo Ihre Daten liegen

- **Auf Ihrem Rechner:** Einstellungen und ein lokaler Index unter `~/.gitoza`
- **In Ihrem Git-Repo** (Branch `gitoza`): geteilte Dateien unter `.gitoza/`


| Im Repo                                       | Was                                               |
| --------------------------------------------- | ------------------------------------------------- |
| `.gitoza/tasks/tickets/<project>/…`           | Tickets und Releases (Markdown + Frontmatter)     |
| `.gitoza/wiki/…`                              | Wiki-Seiten (Markdown, verschachtelte Ordner)     |
| `.gitoza/test/cases/<project>/…/<case_id>.md` | Testfälle (Markdown-Body + YAML-Frontmatter)      |
| `.gitoza/test/runs/<run_id>/`                 | Testläufe (`head.md` / `cases.md` / `results.md`) |
| `.gitoza/test/templates/*.md`                 | Case-Templates (Markdown)                         |
| `.gitoza/config.json`                         | Team-Projekteinstellungen                         |
| `.gitoza/filters/`                            | Team-Filter für Tickets und Tests                 |


Task- und Testdaten bleiben auf dem dedizierten Branch `gitoza` (oder in einem eigenen Repo, das diesen Branch nutzt). Sie mergen sie nicht in Ihre Code-Mainline—Tickets, Wiki und Tests belasten den Anwendungscode nicht.

Mehr Details: [`docs/DATA-LAYOUT.md`](docs/DATA-LAYOUT.md).

## Feedback

Bug-Reports und Feature-Wünsche über [GitHub Issues](https://github.com/gitoza-io/gitoza/issues) sind willkommen. Bitte beschreiben Sie Problem oder Idee klar. Pull Requests sind noch nicht offen.

## Lizenz

Lizenziert unter der **Apache License, Version 2.0** — siehe [LICENSE](LICENSE) und [NOTICE](NOTICE).

## Aus dem Quellcode bauen

Für Entwickler, die die App aus diesem Repository starten möchten:

- **Node.js** 18+
- **Rust** 1.77+ ([rustup](https://rustup.rs/))
- **Tauri-Systemabhängigkeiten** — siehe [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)
- **Git** (CLI) für Repository-Operationen

```bash
npm install
cd frontend && npm install && cd ..
npm run tauri:dev
```

Production-Build: `npm run tauri:build`.

Internals und Architektur: [`docs/README.md`](docs/README.md).
