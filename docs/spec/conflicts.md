# Conflicts

Places where sources disagree, where code contradicts a rule, or where a rule seems dropped. Nothing here is resolved by the spec; each entry ends with the question for the owner. The newest source was used only to place the rule in its area file; each entry says which one that was.

## C-01 Slider reset: always visible or only when different
- Rules: IMP-18, SET-04.
- AGENTS.md: a slider's reset "shows only when it differs from its target".
- Owner msg 2026-11-30 20:13: "make the reset button always visible, not appear when value modified". Code: always present, disabled while equal.
- For number fields in Settings, owner msg 2026-12-05 01:35 said the default button should stay visible "even if equal to default ... do we really need that?"; a code comment (SettingRow.tsx) says the reset button was removed and the default lives in the (i) hint.
- Question: Confirm "always present, disabled at the target" for effect sliders (then update AGENTS.md), and confirm Settings number fields have no reset at all.

## C-02 Preview bars: colour per heard mix or one colour
- Rules: IMP-39.
- AGENTS.md has both "the seek bar shows what was heard: each effect change colours the played part differently (built 2026-12-03)" under the preview playback rules and "Bars in one colour ... no colour per mix" under Preview card layout A.
- Owner msg 2026-12-03 21:22: remove the colours, monotone. docs/plan.md §3 and drawBars.ts follow that.
- Question: Delete the "colours the played part differently" line from AGENTS.md?

## C-03 Preview engine: "two-element engine is being replaced"
- Rules: IMP-29, IMP-30.
- AGENTS.md says the two-element engine in `features/download/preview/` "predates this rule and is being replaced". The folder now holds the AudioContext player (`player.ts`, `segments.ts`); no audio-element engine was found.
- Question: Is the replacement finished, so the sentence can go?

## C-04 Download Finished Sound volume
- Rules: BDP-20.
- docs/next-round-design.md: Tap plays "through the Background Sound audio at its volume".
- Owner msg 2026-12-03 14:37: the volume slider must not affect Tap. Code (`ambient/done.ts`) plays past the slider.
- Question: Update the design doc to "full level, not the mix volume"?

## C-05 Background Sound on shared links
- Rules: SHR-13, SHR-14.
- docs/next-round-design.md lists ambience in the guest view; docs/plan.md §15.6 gives each link a Background Sound choice (Off or one mix).
- Owner msg 2026-12-04 21:32: remove ambience from shares. A code comment (shares.py, owner 2026-12-05): no sound.
- Question: Update docs/plan.md §15.6 and the design doc to say no Background Sound on links?

## C-06 Android Import tab
- Rules: PHN-14.
- docs/plan.md 4b: "Android app: no Import tab; files are imported from Library › Unresolved". Owner msg 2026-12-04 16:15 and plan §15.4f bring the Import tab back; code has it (Topbar.tsx).
- Question: Strike the 4b line?

## C-07 Where the background picture is stored
- Rules: BDP-13, SET-23.
- docs/plan.md §11: the image is stored per account on the server (`GET/PUT /background`). Plan §15 and owner msg 2026-12-04 17:38 put it on each device (AGENTS.md: "the server route was removed").
- Question: Strike §11's server wording?

## C-08 What a Shared link is
- Rules: SHR-02.
- docs/next-round-design.md: links are live and point at the playlist, no server snapshot, a "Shared Links" sidebar, a global Shared collection, roles admin and member.
- Owner msg 2026-12-03 21:00: each share is its own list seeded from its source; owner msg 2026-12-03 21:22: music files shared, no separate global Shared collection. Plan §5 follows the later wording.
- Question: Mark the design doc as superseded in those places?

## C-09 Roles
- Rules: SET-24, LIB-43.
- docs/next-round-design.md and the code have admin and member. docs/plan.md §20 queues Admin / Editor / Listener (owner msg 2026-12-07, option B). Not built.
- Question: Confirm existing members become Editors.

## C-10 Offline quality: per item or one
- Rules: SET-16.
- docs/offline-and-settings-design.md: global Offline Quality plus a per-kept-item override. docs/plan.md 15.7: one Offline Quality for everything kept (owner msg 2026-12-06: "do we really need per playlist selection").
- Question: Is the per-item dropdown gone for good? The old doc still describes it.

## C-11 Old design docs still describe superseded settings
- Rules: SET-18, BDP-01, BDP-16.
- docs/offline-and-settings-design.md lists a separate Maintenance section and one-line descriptions. docs/background-design.md lists Fog Colours, "Breathes with the Music" and nine mixes in a 3×3 grid. Later decisions: Maintenance merged into Server Storage, descriptions may wrap on a phone, ten mixes, one Colour setting, Reacts To Music.
- Question: May the old docs be marked as superseded or rewritten?

## C-12 Logo following the accent
- Rules: BDP-04.
- docs/plan.md §15: "Dropped: logo colour following the accent (owner, 2026-12-04)"; owner msg 2026-12-04 17:16: "forget about touching logo color". Owner msg 2026-12-06 07:02: use A, keep the gradient (the logo follows the colour). Plan 15.8 and the code follow the later one.
- Question: Strike the old "Dropped" line?

## C-13 Fog look
- Rules: BDP-07.
- docs/plan.md 15.8: "Fog: Wander only". Commit d72daa1 and owner msg 2026-12-06 11:00 brought the original mist back as Fog and moved the wandering lights to a look the UI calls Lights.
- Question: Update plan 15.8's Fog line?

## C-14 Storage wording in Stats
- Rules: STA-08, SET-18.
- Owner msg 2026-12-07: name storage by role instead of SSD and HDD. Code still shows "Server SSD" and "Server HDD" (StorageStats.tsx). Queued, not built.
- Question: Which names: Library, Cache, This Device, or the configured paths?

## C-15 Commit rule in this repo
- Rules: PRC-06.
- Project memory: commit along the way in this repo (overrides the global no-commit rule). Global memory: never commit for the user. For this spec the owner said no add or commit, they review and commit.
- Question: Which applies by default? The spec proposes: commit only when the owner allows it for that session.

## C-16 Desktop design doc is partly stale
- Rules: DSK-01 to DSK-11.
- docs/desktop-and-storage.md says "Status: agreed, not built" and bases remote sign-in on a Cloudflare Access service token; its "Changed 2026-12-07" paragraph says Ametone's own sign-in is the wall.
- Question: Rewrite the header and sign-in section?

## C-17 Library Opens On and device name placement
- Rules: SET-10, SET-11.
- Owner msg 2026-12-04 16:15: Library Opens On under This Device's Name. Owner msg 2026-12-04 21:32: the device name moves into Library. Owner msg 2026-12-06 12:05: "move Library Open to be Daily Stories". Plan §2: the device name goes to Account when sign-in is on. Code: Daily Stories, Library Opens On, then the device name (only when sign-in is off).
- Question: Is that final order right?

## C-18 Description length
- Rules: SET-02.
- docs/offline-and-settings-design.md: every description one line at 12 px. Plan §2 (D2): one line on a computer, may wrap to two on a phone, never cut.
- Question: Confirm D2.

## C-19 Tag separator in the files, and the Comment tag
- Rules: IMP-48, IMP-49.
- Owner msg 2026-12-07 asks whether native multi-value tags or a marker tag should carry the separator, and notes "Comment" seems an unused leftover that duplicates "Source". Not decided; docs/plan.md §21 recommends native multi-value tags.
- Question: Decide before changing how tags are written.

## C-20 Rules whose code was not found or is open
- LIB-45 (dynamic playlists lost, under investigation), SET-34 (first-boot flash), PLY-25, SET-30 and SRV-16 (queued), PHN-16 (Back minimises and desyncs), SRV-23 (version compatibility, proposed), IMP-54 (the core still fetches a cover itself), STA-08 (names still SSD/HDD).
- Question: Confirm each stays a rule and keep it in the plan until built.
