# Spot

Local-first Spotify account migration. No hosted backend, no dependencies to install, no paid migration service.

## Setup

1. Install Node.js 22.18 or newer.
2. Create a Development Mode app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard). Register `http://127.0.0.1:8888/callback` exactly. The app owner needs Spotify Premium; authorize both accounts under the app's user management.
3. In Windows PowerShell, run the commands below. If you already cloned the repo, skip the clone command and navigate to its folder. Replace `your_client_id` before running the third command.

   ```powershell
   git clone https://github.com/pilppilo/spot.git
   cd spot
   Set-Content -Path .env -Value 'SPOTIFY_CLIENT_ID=your_client_id' -Encoding ascii
   npm.cmd start
   ```

   On macOS/Linux, use `printf 'SPOTIFY_CLIENT_ID=your_client_id\n' > .env` and `npm start` instead. No client secret or `npm install` is required. Check `node --version` first; Node must be at least 22.18. On Windows, `npm.cmd` avoids PowerShell execution-policy restrictions on `npm.ps1`.
4. Leave the server running and open http://127.0.0.1:8888/ on that computer.
5. Connect source and destination separately. Scan both accounts, review the preview, and click Confirm and transfer. If interrupted, scan and confirm again; keep the local `data/` journal for resuming playlist copies.

## Features and limits

- Liked songs, saved albums, followed artists and playlists. Source account is read-only.
- Private playlist copies preserve supported track/episode order and intentional duplicates. Copies carry a Spot marker in their description for recovery; original descriptions, artwork, visibility and timestamps are not recreated.
- Playlists whose contents are inaccessible are followed as originals when supported instead of copied. Unsupported/local/unavailable items are reported.
- Independent PKCE sessions, loopback-only server, request-origin and CSRF checks. Tokens remain in memory; reconnect after restarting. Journal stays on disk locally and is ignored by Git. No secrets are committed.
- Rate-limit handling, migration preview and resumable playlist copies. Stops on unexpected playlist changes or ambiguous errors rather than overwriting or retrying blindly.

## Verification

`npm test`: five mock regression tests passed on Node 24, including interrupted playlist copy and duplicate preservation. Local HTTP smoke test passed; unauthorized migration returned 403. Real Spotify sign-in and migration have not yet been tested with two authorized accounts. Start with a disposable source playlist before migrating the full library.

[API contract](docs/api-contract.md)
