# Study

The tab between Library and Stats (`#/study`): a timer for focus and breaks over a picture, with a sound of its own. Its settings are kept on the device, per account using it; the time studied is on the server (STA-27). Guards: `frontend/tests/study-check.mjs`, `study-devices-check.mjs`, `study-entry-check.mjs`.

## The timer

- **STY-01** 25 minutes of focus, 5 minutes of break and 4 rounds at first, at most 8 rounds. The pencil opens Focus, Break and Rounds, before and during a session; what is set is remembered. Changed during a session nothing is reset, and the new lengths count from the next round.
- **STY-07** Study's tab and its big view have the players' layout (PLY-66): the time, the sound's name, the rounds, a row of five (Stop, Previous, Play or Pause, Next, Break) and the footer: the pencil and the picture at the left, full screen at the right. What needs a session is greyed out without one. A press above the controls opens the big view, also without a session.
- **STY-02** A line per round and a cup for each break between them; no break after the last round. The line of the round now fills as it passes. The lines only show, they are not pressed.
- **STY-03** Start opens the big view: the same layout over the whole window. It slides up and down like the full player: the arrow at the top left, the footer's button, Esc, Back and a drag down leave it and the timer runs on. No island in it. Pause stops the timer and its sound. Break goes on to the break, in a break to the next round (greyed out in the last round).
- **STY-04** The time counts by the clock, also while the page is in the background or the phone sleeps. A page loaded again finds its session paused where it was.
- **STY-05** Bell After Each Round, on at first: a singing bowl after each round and each break, also in the Android app with the screen locked (STY-37).
- **STY-08** A break pauses Study's sound: it fades out as the break begins and comes back with the next round, unless it was paused by hand. Previous, Next and the island's Play start it in the break. The second line says "Paused for the break".
- **STY-06** On a computer the picture takes the height the cards leave, and the island's room under the cards is always free: with an island they show whole above it, and nothing changes size when it comes or goes.

## Pictures

- **STY-10** Rain on Glass (first), By the Fire, Old Books, Misty Hills, Harbour, and your own, chosen with the picture button in the footer, also during a session. They are CC0, credited in `frontend/src/features/study/pictures/CREDITS.md`. What lies on a picture is white on a dark veil in every theme; the cards, lists and island follow the theme.

## Sound

- **STY-20** Radio, Playlist, Ambience (first) or None (silence: no music and no Background Sound), one at a time, no mixing and no volume of its own (Ambience follows Background Sound's volume). The card has the same two rows for all four: what plays (greyed out with None) and the bell.
- **STY-21** Ambience is Study's own choice of the ten mixes, with One Mix, All in Turn, Shuffle and Change Every. It does not turn on Background Sound.
- **STY-22** Radio: stations are searched by name or kind of music in the open Radio Browser list, which gets the typed words and nothing else. Five stations come with the app (LoFi Cafe Chilling, the first choice; LOFI BEATS, FluxFM Chillhop, Hunter.FM Lo-Fi, Nightwave Plaza) and cannot be removed. SomaFM is left out: it does not allow other apps. Streams the page cannot play (not https, or HLS) are not listed. The station chosen as the list closes joins the list after the five; × removes it. A station that breaks off is tried again three times, then a message says so.
- **STY-23** Playlist: any of your playlists, in its order, from the start again at its end. Its songs do not count as plays or in Stats.
- **STY-24** A tap in one of these lists plays the station, playlist or mix as a try. Without a session it ends as the list closes, and music that was playing goes on.

## The island and your music

- **STY-30** There is one island and it always belongs to one side; its content changes in place, it never goes away between two owners. Without a session it is the library's, in the Study tab too. From Start to the end it is Study's on every tab, also in a break and while paused: previous, pause and next for the five stations and yours, the playlist's songs or the mixes. Its Pause stops the sound alone; the big Pause, a headset's and the lock screen's stop the timer and the sound. A tap on it opens the big view.
- **STY-31** On a computer the island has Stop where the player has its ×; it ends the session. On a phone Stop is in Study, and the island is not swiped away. In the Library on a computer the player panel stays, with your own song.
- **STY-32** Study and other music do not mix. Opening the tab changes nothing. Start pauses the library, Import and Background Sound without asking, whatever Study's sound is. At the end or on Stop Study's sound ends and the island is the library's again, your song paused at the same second (without a song there is no island); Background Sound returns by its own rule. Stop asks nothing.
- **STY-33** Every tab can be used during a session, and leaving the Study tab asks nothing. Whatever is about to sound asks "End the session?" first (`app/sessionGate.ts`): a song, Play in the player, a song in Import, an opened file, playback moved here from another device. End Session ends it and plays what was pressed, Keep Studying changes nothing. Music sent to this device by another one (PLY-46) is refused during a session.
- **STY-34** A song open in Import has the island meanwhile (it holds Cancel and Save), then it is Study's again. Opening it neither ends nor pauses the session. A sound tried without a session (STY-24) leaves the island with the library, paused.
- **STY-35** Stop When Idle For waits while a session runs (PLY-65).
- **STY-36** Space pauses the timer in Study, elsewhere Study's sound. The logo's tap pauses and resumes Study's sound during a session.
- **STY-37** The session is in the phone's notification and lock screen and in the computer's media entry (GNOME's notification list, the media keys), from Start to the end, also in a silent break, while paused and with None (`card.ts`). One entry, the one music has:
  - A round: "Focus · Round 2 of 4", "Until 15:20 · Rainy Night" (without the sound's name with None). A break: "Break", "Until 15:25 · Next: round 3". Paused: "Paused · Round 2 of 4", "14:12 left".
  - Study's picture; on Android a bar through the round or break, which is not dragged. Previous, Pause and Next; with None only Pause. A tap on Android opens Study.
  - The Android app stays awake for the whole session: its service holds the phone awake and wakes the page as a round or break ends (`PlaybackService.java` in ametone-android). A computer keeps the entry through silence with a silent sound (`silence.ts`).

## Today and This Week

- **STY-40** Today: the time against the goal (2 hours at first, set by a tap on it), finished rounds, days in a row (a minute counts), and the best two hours of the last 30 days once there is an hour to go by. This Week: the days from Monday as bars, and their sum. Only focus counts, not breaks or pauses.
