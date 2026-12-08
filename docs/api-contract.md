# API contract (2026-12-08)

Target Spotify Development Mode. [Migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide) requires Premium for the app owner and permits five authorized users for new apps. Both accounts must be authorized; verify different IDs using GET /me.

Use Authorization Code with PKCE and a registered loopback redirect (http://127.0.0.1:8888/callback). Source scopes: user-read-private, user-library-read, user-follow-read, playlist-read-private, playlist-read-collaborative. Destination adds user-library-modify, user-follow-modify, playlist-modify-private and playlist-modify-public only if needed.

| Inventory | Read |
|---|---|
| Liked tracks | GET /me/tracks |
| Albums | GET /me/albums |
| Artists | GET /me/following?type=artist |
| Playlists | GET /me/playlists |
| Playlist contents | GET /playlists/{id}/items |

Follow each next URL including cursor-paged artists. Only allow api.spotify.com/v1 URLs. Dev Mode only exposes playlist contents to owners or collaborators. Other playlists can be considered for following as originals; do not pretend they were cloned. Handle null/local/unavailable entries explicitly.

Destination library saves/follows: PUT /me/library using Spotify URIs, maximum 40 per request. Create private playlist: POST /me/playlists; add ordered items through POST /playlists/{id}/items (preserve repeats). Reconcile actual destination state after ambiguous writes rather than blindly retrying. Honor Retry-After when throttled. Never remove source items.

References: [PKCE](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow), [scopes](https://developer.spotify.com/documentation/web-api/concepts/scopes), [library save](https://developer.spotify.com/documentation/web-api/reference/save-library-items), [playlist additions](https://developer.spotify.com/documentation/web-api/reference/add-items-to-playlist). Documentation verified; actual authorized Spotify accounts not tested.
