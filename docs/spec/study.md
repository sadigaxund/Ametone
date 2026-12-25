# Study

The tab between Library and Stats (`#/study`): a timer for focus and breaks over a picture, with a sound of its own. Its settings are kept on the device, per account using it; the time studied is on the server (STA-27). Guard: `frontend/tests/study-check.mjs`.

## The timer

- **STY-01** 25 minutes of focus, 5 minutes of break and 4 rounds at first. Minus and plus beside the time change the focus in steps of 5 minutes, only before Start. A tap on the round lines opens Focus, Break and Rounds; what is set is remembered. Changed during a session nothing is reset, and the new lengths count from the next round.
- **STY-07** The time stands in the middle of the picture; the rounds and the buttons are centred along the bottom, on phone and computer. The button at the picture's top right opens the big view, also without a session.
- **STY-02** A line per round and a cup for each break between them; no break after the last round. The line of the round now fills as it passes.
- **STY-03** Start opens the big view: the picture over the whole window, the time, and along the bottom one line with the sound (previous, its name, next; a long name glides), the rounds, and stop, pause, on to the break (in a break: on to the next round; greyed out in the last round). It slides up and down like the full player: the arrow at the top left, Esc, Back and a drag down leave it and the timer runs on. No island in it; the one Pause stops the timer and whatever sounds. The tab shows the same three buttons.
- **STY-04** The time counts by the clock, also while the page is in the background or the phone sleeps. A page loaded again finds its session paused where it was.
- **STY-05** Bell After Each Round, on at first: a singing bowl after each round and each break. On a locked phone with no sound playing it may come late, when the phone wakes the app.
- **STY-06** On a computer the picture takes the height the cards leave, and the island's room under the cards is always free: with an island they show whole above it, and nothing changes size when it comes or goes.

## Pictures

- **STY-10** Rain on Glass (first), By the Fire, Old Books, Misty Hills, Harbour, and your own, chosen with the small button in the picture's corner. They are CC0, credited in `frontend/src/features/study/pictures/CREDITS.md`. What lies on a picture is white on a dark veil in every theme; the cards, lists and island follow the theme.

## Sound

- **STY-20** Radio, Playlist, Ambience (first) or None, one at a time, no mixing and no volume of its own (Ambience follows Background Sound's volume). The card has the same two rows for all four: what plays (greyed out with None) and the bell.
- **STY-21** Ambience is Study's own choice of the ten mixes, with One Mix, All in Turn, Shuffle and Change Every. It does not turn on Background Sound.
- **STY-22** Radio: stations are searched by name or kind of music in the open Radio Browser list, which gets the typed words and nothing else. Five stations come with the app (LoFi Cafe Chilling, the first choice; LOFI BEATS, FluxFM Chillhop, Hunter.FM Lo-Fi, Nightwave Plaza) and cannot be removed. SomaFM is left out: it does not allow other apps. Streams the page cannot play (not https, or HLS) are not listed. The station chosen as the list closes joins the list after the five; × removes it. A station that breaks off is tried again three times, then a message says so.
- **STY-23** Playlist: any of your playlists, in its order, from the start again at its end. Its songs do not count as plays or in Stats.
- **STY-24** A tap in one of these lists plays the station, playlist or mix as a try. Without a session it ends as the list closes, and music that was playing goes on.

## The island and your music

- **STY-30** From Start on the island shows Study's sound on every tab, with previous, pause and next: the five stations and yours, the playlist's songs or the mixes. Its Pause, a headset's and the lock screen's stop the sound alone; the big Pause stops the timer and the sound. A tap on it opens the big view.
- **STY-31** On a computer the island has Stop where the player has its ×; it ends the session. On a phone Stop is in the big view, and the island is not swiped away. In the Library on a computer the player panel stays, with your own song.
- **STY-32** Opening the tab changes nothing. Start pauses your music and Background Sound and begins Study's sound. At the end or on Stop Study's sound ends and your song is in the player at the same second, paused; Background Sound returns by its own rule.
- **STY-33** With None your music plays on and the island is the player's; the timer's Pause holds it too, and Resume brings it back. The big view's line then has your song. Without a song it says No Sound.
- **STY-34** One is heard at a time. A song you press during a session quiets Study's sound and the island is the player's; Study's returns with a sound chosen in the card. A song open in Import quiets it too and has the island meanwhile; the timer runs on.
- **STY-35** Stop When Idle For waits while a session runs (PLY-65).
- **STY-36** Space pauses the timer in Study, elsewhere Study's sound while the island shows it.

## Today and This Week

- **STY-40** Today: the time against the goal (2 hours at first, set by a tap on it), finished rounds, days in a row (a minute counts), and the best two hours of the last 30 days once there is an hour to go by. This Week: the days from Monday as bars, and their sum. Only focus counts, not breaks or pauses.
