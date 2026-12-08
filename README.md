# Spot

Local-first Spotify account migration. No hosted backend, no dependencies to install, no paid migration service.

## Setup

1. Install Node.js 22.18 or newer.
2. Create a Development Mode app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard). Register `http://127.0.0.1:8888/callback` exactly. The app owner needs Spotify Premium; authorize both accounts under the app's user management.
3. Clone this repo and create a local `.env` file containing `SPOTIFY_CLIENT_ID=your_client_id` (see `.env.example`). No client secret required.
4. Run `npm start`, then open http://127.0.0.1:8888/ on that computer.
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
