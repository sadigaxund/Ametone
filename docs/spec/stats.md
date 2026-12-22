# Stats

The Stats tab, stories, listening data, number cards.

- **STA-01** Stats keeps running totals only (per day, weekday-hour, per track), no history, no effects usage, no per-device split, no "how playback was started". Nothing leaves the server.
- **STA-02** The tab's range control is Week · Month · Year · All, segments of equal width; the range and the Top tab are remembered, as are other collapsible components in the tab.
- **STA-03** Tab layout: Stories, Listening (tiles, calendar heatmap, weekday × hour heatmap, Top beside Lists), Library, Storage and speed.
- **STA-04** Heatmap cells keep a square shape with 1-2 px more gap; weekday labels, legends and the 24:00 label are present; the "Every Day This Year" legend ends with a second "Dec".
- **STA-05** Number cards all have the same rows: label with icon on the right, value, then change (a badge, then "more" or "less" than in the same number of days before, short enough for a phone) or plain detail, optional bar pinned to the bottom, so a row of cards lines up; text is centred symmetrically.
- **STA-06** Top card, option D: number one large with its cover (round for artists), "#1 This Month" in the accent, then sub, time and plays; two to five as a compact list with time only. No bars. Beside it, Lists rows share centres and height. Genres card is "Genres in Library".
- **STA-07** "Time to First Sound" is a chart on a log axis (device, SSD, HDD, Compact), never a tile; circles are the same size, centred on the line, never overlapping; no technical stats in stories.
- **STA-07a** Time to first sound runs from the Play that asked for it (a track restored paused starts its clock at Play, not at load). A play's source is the one its first request came from (a hot copy finished during the play does not relabel it); a play whose source the server no longer knows counts in neither the sources nor the times.
- **STA-08** Where the plays come from: terms follow the library's role, not disk type (Library, Cache, This Device) because the app cannot know what media a folder is on.
- **STA-09** No card subtitles like "Each opens in the Library".
- **STA-10** Stories: five a day, fixed all day; More shows the next five of today's applicable rules, each once per round. Only applicable, user-interesting rules; never technical ones (no SSD or cache stories). Each story opens its tracks as a temporary list. Their text keeps 4.5:1 on every colour and hue: a colour field starts at lightness 0.45 at most (`.story-field`).
- **STA-11** Story text: at most 3 lines on the smallest card (checked), a number never splits from its word, no full stops, no commas in the big line, balanced wrapping, short variant per rule. The highlighted part is white, the rest 72 % white, and the text must be readable on every colour (never pink-on-pink). Story colours follow the accent (not hard coded).
- **STA-12** Daily Stories show full screen once a day on the first open (setting Daily Stories, on by default, always available in Stats). Tap right for next, left for back; no X on the card (swipe down or Back on a phone, Esc or a click on the dimmed area on desktop; the card is centred over the dimmed Library). Progress segments on top. Closing lands on the Library.
- **STA-13** In the Stats tab stories are a desktop mosaic (one big, four small) or a phone swipe row with dots; with a single story it fills the width/centres. With no stories yet, one muted line says they come after a few days of listening.
- **STA-14** Temporary list view from a story or a Lists row: kind "From Your Stats" (each story may have its own short title), "‹ Stats" link, round Play, bar [Shuffle | Save as Playlist | ⋮]; forgotten when left unless saved.
- **STA-15** "Most skipped" is not a stat; "Ambience Listened" (Background Sound time per range) replaces it.
- **STA-16** Stats are tied to track identity, so renaming a track or artist keeps its stats.
- **STA-17** Stats belong to the account (per-user files); the first admin keeps the old file.
- **STA-18** Library touches: list header meta shows "N plays · X listened"; the track tooltip adds time listened; the header meta line does not wrap (shortened).
- **STA-19** On phones Stats shows cards instead of cramped tables (Stats › Shared too).
- **STA-20** Lists (L1): every row is icon | label | number | chevron; "Ambience" reads just that, with its time in the number column and an empty chevron slot.
- **STA-21** Where Plays Came From (P2): the note ("104 plays · 9 wake-ups") sits under the title; a 2 x 2 legend with the short names Device, Hot, Library, Compact and the share right-aligned; an (i) in the title explains the names and wake-ups.
- **STA-22** Stat tiles (S1): one number and one short detail that fits a phone, never two facts joined by "·". Library: Tracks, Total Length, On Disk ("Mostly MP3"), Formats (count, top two names), then one card with three equal counts: Artists, Albums, Genres.
- **STA-23** Stats opens at once: the last report on this device shows while the server's fresh one loads, then is replaced by it. Kept per server and account (another one never sees it), one day's reports together; stories from an earlier day are left out (stories are for today). No stored report: the page waits as before.
- **STA-24** Stats survive a file that cannot be read: the old file is kept, the server goes on from its newest daily copy (one a day for 7 days, one a month for 12 months), and Stats says what happened in a plain card until OK is pressed on that device. Without a copy, the plays the tracks remember are put back, never their days or minutes. A server stop loses no listen.
- **STA-25** Guests' Listening is drawn like Added per month: thin bars, the last 12 months for Year and All, the days for Week and Month. Something heard for less than a minute reads "Under 1 m", never "0 m", everywhere in Stats and on a Shared list.
