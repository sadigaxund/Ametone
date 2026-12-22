# Navigation

Back, Forward and reload, in the browser, the desktop app and Android's Back button.

- **NAV-1** A press that opens a page adds one step to the history. A move the app makes by itself replaces the current step: an old address, a page that is gone (a deleted playlist or share), a page this person may not open, the next track of a review.
- **NAV-2** Every page has its own address, and the address is enough to show it again after Back, Forward or a reload. A list opened from Stats keeps its tracks with its history step.
- **NAV-3** Closing a page (Cancel, Save, its Back button) goes to where it was opened from and leaves no step of its own: Back afterwards shows what was before that.
- **NAV-4** A track's editor keeps the track's address (`#/library/edit/<id>`) while it is open, with Import lit in the bar. Back or another tab leaves the track open until Save or Cancel, and the Import tab goes back to it. Back to Import's own page closes a track with nothing changed. In the Android app and for the phone's own files too.
- **NAV-5** A sheet or the full player takes one step while it is open: Back closes the top one and nothing else. Closing it another way, or opening a page from it, leaves no empty step behind. The daily stories are one step, however many were looked at.
- **NAV-6** Changes in the open editor are not lost without a question, and nothing is asked when nothing was changed: a reload or a closed tab asks (the browser's own question, the desktop app's on its window), and Edit on another track asks "Discard your changes?" with Keep Editing. A track moved to the Trash, here or on another device, leaves the editor without a question; a refused delete keeps the edit. Also in the Android app and for the phone's own files.
- **NAV-7** A press on the tab of the page already open (Library, Stats, Settings) scrolls it to its top, smoothly, at once with reduced motion or while moving with keys. Coming from another tab keeps the page's scroll. Guard: `frontend/tests/tap-and-modes-check.mjs`.
- **NAV-8** Arrow keys move the selection: on a TV from the start, on a computer from Tab until Esc or a mouse click. Until then a computer's arrows seek and scroll (PLY-51). Touch stays as it is. Code: `frontend/src/app/keys/`.
- **NAV-9** Areas: top bar, sidebar, page, docked player, or the open dialog alone. Arrows stay inside one until its edge, then go to the neighbour, which selects what it had last. Something is always selected: when it goes from the page, the same place is selected again, in a list the first track at the start. A section picked in Settings' index is where Right then goes, and the open tab, pressed again, starts its page over.
- **NAV-10** A row (track, sidebar entry) is one stop. OK or Enter presses it, Right goes to its buttons, Up and Down from those go back to the rows. Holding OK opens the same menu as a right-click, and closing a menu returns to where it was. The page scrolls so the selection is never under the top bar or the player, and by part of a screen where the next stop is far away.
- **NAV-11** Search: Down, or Enter on the keyboard, goes to the first result. The player comes after the last one. On a TV a text field opens the keyboard only when OK is pressed on it.
- **NAV-12** Android's Back lets go of a slider or closes an open menu first. A remote's Menu key opens and closes the full player from anywhere, with Play / Pause selected.

Guard for NAV-8 to NAV-12: `frontend/tests/arrow-keys-check.mjs` (every stop of the main screens is reached).
Guard: `frontend/tests/nav-history-check.mjs` (computer and phone width, Chromium and Firefox), `deleted-edit-check.mjs` and `desktop-unsaved-check.mjs` (the desktop window). Android's Back: PHN-26.
