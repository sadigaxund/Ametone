# Navigation

Back, Forward and reload, in the browser, the desktop app and Android's Back button (owner 2026-12-13: browser history done properly, everywhere).

- **NAV-1** A press that opens a page adds one step to the history. A move the app makes by itself replaces the current step: an old address, a page that is gone (a deleted playlist or share), a page this person may not open, the next track of a review. _(source: owner msg 2026-12-13; docs/plan.md)_ _(code: frontend/src/app/router.ts navigate, replaceWith)_
- **NAV-2** Every page has its own address, and the address is enough to show it again after Back, Forward or a reload. A list opened from Stats keeps its tracks with its history step. _(source: owner msg 2026-12-13)_ _(code: frontend/src/app/router.ts; features/stats/statsList.ts)_
- **NAV-3** Closing a page (Cancel, Save, its Back button) goes to where it was opened from and leaves no step of its own: Back afterwards shows what was before that. _(source: owner msg 2026-12-13)_ _(code: frontend/src/app/router.ts closeTo)_
- **NAV-4** A track's editor keeps the track's address (`#/library/edit/<id>`) while it is open, with Import lit in the bar. Back or another tab leaves the track open until Save or Cancel, and the Import tab goes back to it. Back to Import's own page closes a track with nothing changed. _(source: owner msg 2026-12-13; IMP-40)_ _(code: frontend/src/features/download/ImportPage.tsx, edit/editMode.ts)_
- **NAV-5** A sheet or the full player takes one step while it is open: Back closes the top one and nothing else. Closing it another way, or opening a page from it, leaves no empty step behind. The daily stories are one step, however many were looked at. _(source: owner msg 2026-12-13)_ _(code: frontend/src/util/useBackToClose.ts)_
- **NAV-6** Changes in the open editor are not lost without a question, and nothing is asked when nothing was changed: a reload or a closed tab asks (the browser's own question, the desktop app's on its window), and Edit on another track asks "Discard your changes?" with Keep Editing. _(source: owner msg 2026-12-13)_ _(code: frontend/src/features/download/edit/editMode.ts editChanged, enterEdit; desktop/main.js will-prevent-unload)_

Guard: `frontend/tests/nav-history-check.mjs` (computer and phone width, Chromium and Firefox) and `desktop-unsaved-check.mjs` (the desktop window). Android's Back: PHN-26.
