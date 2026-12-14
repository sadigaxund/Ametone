# Process

How work is done in this repo.

- **PRC-01** For layout, information architecture or visual changes, show 2-3 rendered mockup alternatives in the product's real theme (phone view too where layout reflows), labelled A/B/C with one marked recommended, and wait for the owner's pick before implementing. Small bug fixes and unambiguous polish need no mock.
- **PRC-02** Options are described in neutral language, each with facts; exactly one carries "(recommended)".
- **PRC-03** Agreed designs are recorded in the repo as decisions and checklists, ticked in the same commit that builds them, so a session after compaction reads them first; rules the owner asks to "lock" go into AGENTS.md or this spec, never only into assistant memory.
- **PRC-04** On a long message with several points: answer the questions first, keep a list of the requests, and implement only once nothing is left to ask. Open questions also go in the chat reply, never only in a doc.
- **PRC-05** A question is not approval: change something that works only on an explicit yes, one change at a time with evidence.
- **PRC-06** Work is committed and pushed to `main` along the way; there are no other branches. Releasing happens only on the owner's word. Each piece of work ends with `npm run validate` (typecheck, lint, build) and the guards it touches.
- **PRC-07** No AI attribution or session links in commit messages or PR bodies.
- **PRC-08** A release has a simple summary of what changed and signed tags. Publishing the GitHub release moves the `latest` branch (what Nix users follow) and the Docker `latest` tag.
- **PRC-09** Changing a backend route needs a restart of the owner's server: say so plainly in the reply.
- **PRC-10** Machine care: headless browser renders are rare, small and single (the owner's machine has limited RAM); test runs run serially; no parallel heavy jobs.
- **PRC-11** Guards: `npm run validate`; `frontend/tests/layout-equal-height.mjs`; `backend/tests/` checks (accounts_check, playback_check, stories_check, fx_chunk_check, offline_merge_check, remote_check, library_files_check). The preview proof is a click-track probe in Chromium and Firefox with audio to a null sink. A change near a guarded rule runs the guard.
- **PRC-12** Android work is tested on Waydroid; after an Android-relevant change, rebuild the APK and install it right away; later also on a real phone by wireless debugging when the owner connects it.
- **PRC-13** When a rule is changed, the spec and any design doc are updated in the same commit; a change that breaks a rule needs the owner's OK first.
- **PRC-14** The owner's perspective on a fix: do not answer a regression report with a proposal; fix it. A fix claim needs verification that reproduces the symptom (for example frame times during a page freeze for animation stutter).
- **PRC-15** Docs and READMEs are short how-to-use texts: no layout trees, no development history, one fact per sentence, no dates or status words in docs of rules, reasons in one design doc.
- **PRC-16** No subagents or workers unless the owner asks for them. Their output is checked before anything is ticked or reported.
- **PRC-17** my-you-eye issues are collected in `.dev/port/my-you-eye-notes.md` and filed all together just before a release; each carries a generic description and an example of what the app did. After the library is updated, local stand-ins and workarounds are removed.
- **PRC-18** Sounds come from real recordings (CC0), found first; do not synthesise recognisable sounds. Credits are kept in `frontend/public/ambient/CREDITS.md`.
- **PRC-19** When the owner reports a regression mid-work ("did you break X"), investigate and report cause before changing more; and say what remains unfinished at the end of a long run.
- **PRC-20** Nothing private ends up in the public repo: code, docs, placeholders and the Android app name only public plugins; no personal data; no private notes.
- **PRC-21** Docs hold rules and facts only, never their history: no links to claude.ai or other private pages, no owner quotes or dates of decisions, no "source" or "code" tags, no plan item numbers, no "was" or "until" notes, no test counts. A decision's story lives in git and the plan, not in the rule.
- **PRC-22** A code comment says what the code does, plainly, in at most two lines. No justifying, no history, no names of mocks or options. One that needs a third line is rewritten, or the code is. Longer only for a list that is data (a route table, commented settings for users); a check's header adds its usage line.
