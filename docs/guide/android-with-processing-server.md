# Android App With a Processing Server

The phone keeps its own library (its Music Folder); a server without a library adds effects, links and search to
Import. A saved track is rendered on the server and copied into the Music Folder.

1. Run a [Processing-Only Server](processing-server.md).
2. In the app: Settings › Library › **Connect to a Server**, and enter its address. Settings › Library then says
   "Processing only" with that server's name; Disconnect goes back to the phone alone.
3. Import shows the server's sources (Search, links) above This Phone and Files. Effects work as on a server.

The library, playlists, stats and Trash stay on the phone. When the server later gets a library of its own, the app
moves over to it by itself ([Android App With a Server](android-with-server.md)).
