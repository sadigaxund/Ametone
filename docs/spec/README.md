# Ametone behaviour spec

One place that lists every agreed behaviour and design rule of the app, so a later change cannot silently drop one. It collects what the owner said in past sessions, the design docs, AGENTS.md, the plan and the decisions recorded in code comments.

## How to use it

- Before changing an area, read its file here. A change must keep every rule in it.
- A change that breaks a rule needs the owner's OK. Update or remove the rule in the same commit as the change, with the date and the owner's words.
- New agreed behaviour is added as a rule in the same commit that builds it. Behaviour the owner calls "locked" gets a rule here, not only a note in a design doc or an assistant memory.
- Where two sources disagree, the newest one is written as the rule and the disagreement is listed in `conflicts.md`. Do not settle a conflict without the owner (the first 20 were settled 2026-12-07).
- Owner preferences read from answers that could not be tied to a decision are in `preferences.md`.

## Rule format

`**AREA-NN** rule in plain words. _(source: date and where)_ _(code: path, or "NOT FOUND" with a note when the rule is queued, open, or the code seems gone)_`

Ids are per area and numbered in reading order. An id is never reused; a removed rule keeps its number in the git history. A source is one of: `owner msg <date>` (the owner's message, kept outside the repo), a file in `docs/` or `AGENTS.md`, `commit <hash>`, a code comment, or a project memory note.

## Areas

| File | Prefix | Covers |
|---|---|---|
| [player.md](player.md) | PLY | Mini bar, phone island, full player, queue, shuffle and repeat, media controls, shared playback, the logo as play state |
| [library.md](library.md) | LIB | Sidebar, Browse, list header, filters and sort, playlists, pins, Unresolved, batch edit, covers, offline marks |
| [import.md](import.md) | IMP | Import tab, sources, effects card, preview playback, preview card, metadata card, saving, editing, tag separator |
| [sharing.md](sharing.md) | SHR | Shared lists, share dialog, guest page, hearts, expiry, share display |
| [stats.md](stats.md) | STA | Stats tab, stories, number cards |
| [settings.md](settings.md) | SET | Settings page rules, Library, Storage, Account, Users, Plugins, server addresses |
| [backdrop.md](backdrop.md) | BDP | Looks, rain, colour and image, Background Sound, Download Finished Sound |
| [phone.md](phone.md) | PHN | Android app, phone library, upload, away mode, offline |
| [desktop.md](desktop.md) | DSK | Desktop app and its modes |
| [server.md](server.md) | SRV | Modes, storage tiers, plugins, accounts, compatibility, deployment |
| [roles.md](roles.md) | ROL | Who may see and do what: Listener, Editor, Admin, guests |
| [navigation.md](navigation.md) | NAV | Back, Forward and reload, what adds a step, closing pages and sheets |
| [visual-language.md](visual-language.md) | VIS | Rules that apply to every screen |
| [process.md](process.md) | PRC | How work is done: mockups, guards, commits, releases |
| [conflicts.md](conflicts.md) | C | Disagreements between sources, and how the owner settled them |
| [preferences.md](preferences.md) | | Owner preferences read from answers to mockups that are gone |

## Source documents

`AGENTS.md` (code map and locked layout rules), `docs/plan.md` (build order and decisions), `docs/next-round-design.md`, `docs/offline-and-settings-design.md`, `docs/background-design.md`, `docs/shared-playback-design.md`, `docs/desktop-and-storage.md`, `docs/android-states.md`. Several are partly out of date; `conflicts.md` lists where.
