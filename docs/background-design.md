# Background: Fog, Rain and Background Sound

> **Changed 2026-12-04 (docs/plan.md phase 4):** a background look is picked from cards: Fog (Still / Glow / Mist), Aurora, Motes (one soft beam wandering and changing angle), Waves or None. "Breathes with the Music" became Reacts To Music: Off / Gently (the whole look brightens on loud moments) / Bands (lows, mids and highs each move their own part, from three band curves the server measures once per track: `/library/{id}/envelope` `bands`). Rain and ripples are drawn in one canvas, Glow and the new looks in a quarter- or half-size canvas; the loop draws at most 30 frames a second, 15 while you scroll, drag or type, 10 with the window in the background, and halves the rain and mist if the browser falls behind (`features/backdrop/pace.ts`).

Locked 2026-12-02 from the mocks "Ametone Fog Mock" and "Ametone Background Sound". Build from this; change it only with the user.

## Look (Settings › Display, this device)

| Setting | Choices | Default |
|---|---|---|
| Fog | Off · Still · Glow · Mist | Mist |
| Fog Colours | Rain Blue · From the Cover | Rain Blue |
| Breathes with the Music | on/off | on |
| Ripples | on/off | on |
| Rain | Off · Drizzle · Steady | Steady |

*Superseded: Fog Colours is now one Colour setting (2026-12-06); Breathes with the Music is Reacts To Music (2026-12-04); the look is picked from cards (BDP-01).*

- Still is the old two-glow backdrop, not moving. Glow is four soft patches drifting and swelling (60 to 110 s loops). Mist is flowing noise drawn small on a canvas and stretched.
- A still grain sits over the fog at very low opacity: faint gradients otherwise show as rings (banding).
- From the Cover takes three colours from the playing track's cover and glides to them over 2.5 s.
- Breathes with the Music brightens the fog on the music's peaks. The peaks come from `GET /library/{id}/envelope` (loudness 20 times a second, computed once per track version on the cache SSD, from the Compact or hot copy when there is one), never from routing the player's audio.
- Ripples: drops landing along the bottom edge leave small rings. Only with Rain on.
- The fog is never brighter than the Glow mock's B level. Nothing animates under "reduce motion".

## Background Sound (Settings › Ambience, this device)

Rain and water while no music plays. Off by default.

- Toolbar: Volume · Play (One Mix, All in Turn, Shuffle) · Change Every (3, 10, 30 min; off for One Mix) · Stop When Idle For (Never, 30 min, 1 hour, 2 hours; default 1 hour).
- (Superseded 2026-12-06: ten mixes, see docs/spec/backdrop.md BDP-16.) Nine mix cards in a 3 by 3 grid (2 columns on tablets, 1 on phones), each with a play button, name, a short line and a live level meter. The playing card is lit. No list of the single sounds.
- Mixes: Rainy Night, By the Window, Shore, Rain at Sea, Night Storm, Forest Rain, Cabin, Brook, Windy Coast, Rainy Highway (added 2026-12-02, ten so the cards fill two columns; cars hiss past, no horns or engines). Every card is tagged Light, Medium or Heavy. Their layers and random events are in `frontend/src/features/ambient/mixes.ts`.
- Every loop crossfades its end into its start. Events (thunder, single waves, gusts) fire at random times and sides, so a mix never repeats exactly.
- No high, ringing sounds (birdsong, crickets, chimes): the user dislikes them.
- Mixes glide into each other over 10 s. Shuffle never repeats one before all have played.

### Hand-over with the music

- Music means the library player playing on this device, or the effect preview playing.
- A track starts: the sound fades out over 1.2 s; the music starts at once.
- Pause: the library player fades out over 0.35 s, then pauses. Play fades in over 0.25 s.
- After the music stops, the sound waits 1.5 s, then fades in over 3 s. A quick pause and play never brings it back.

### Idle

- Idle means no click, key, touch, wheel or pointer movement on the page.
- Sound: after the Stop When Idle For time, it fades out over 10 s and stays off until a mix is picked or music plays and stops again.
- Visuals: fog and rain pause while the page is hidden, and after 2 minutes idle while the window has no focus. Any input or focus resumes them at once.

## Sources

All sounds are CC0 from OpenGameArt, or generated here (Soft, Trees, Brook). The list with links is `frontend/public/ambient/CREDITS.md`.
