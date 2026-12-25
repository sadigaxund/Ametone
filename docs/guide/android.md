# Android App

On its own, the Android app is a player and tag editor for one Music Folder on the phone: no server, no account.

1. Install the Ametone Android app from Google Play (coming soon):

   <!-- Template until the app is on Google Play: the link opens its store page once it is published. -->
   <a href="https://play.google.com/store/apps/details?id=io.github.sadigaxund.ametone"><img alt="Get it on Google Play" src="https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png" height="64"></a>

2. Open Library and **Choose Music Folder**. The app reads the folder's files and their tags; a new folder asks once
   whether to **Add**, **Review** or **Review Later** (Unresolved).
   On a device without a folder picker, such as a Fire TV, this button is greyed: connect to a server instead
   ([On a TV](android-with-server.md#on-a-tv)).
3. Play, edit tags (written into the files), make playlists and Favorites. A file without a title is called by
   its file name.

**Import** (the Import tab): search the music already on the phone (**This Phone**, the first of the Search card's
sources; **Music**, or **All Audio** for recordings and other sounds too; other apps' own folders, such as WhatsApp's,
are never searched) or **Choose Files**. A file opens in the editor at once and is copied into the Music Folder with the
details you give it; several at once ask whether to **Add**, **Review** or **Review Later**. **Delete After Import** (under **Advanced** while a song is open) removes the
original once its copy is in. Import's player pauses when you leave the app.

**Unresolved** holds tracks you set aside: with **Review Later** at an import, or with **Move to Unresolved** in a
track's menu. They play from there, but are not in the rest of the library. **Review** opens one in the editor,
**Resolve** puts it into the library as it is, and **Resolve All** does that with all of them. Until then
it has no Favorite, Share or Add To.

**Links:** with a server that has a source plugin, paste a link into the Search field, whichever source is picked, or
share it to Ametone from another app's share menu. It opens in Import. With a song still open there, Ametone asks before
it replaces it. Android may also suggest **Import to Ametone** in the share menu; it chooses these by
what you use. The same entry in the app icon's long-press menu opens Import.

**Other audio files:** tap one in a file manager or a chat and choose Ametone. It plays at once and is not added to
anything. The Import button beside the title opens it in Import.

**Trash:** deleted tracks wait 30 days in the Music Folder's hidden `.trash` folder.

**Backup:** Android's own backup keeps the app's library (playlists, Favorites, plays, tag edits); Settings › Library ›
Backup › Export also saves it to a file. The music files are yours to back up.

Effects, links and search need a server: [Android App With a Server](android-with-server.md), or a server without a
library just for imports: [Android App With a Plugin-Only Server](android-with-plugin-only-server.md).
