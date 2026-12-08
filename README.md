# Spot

Local-first Spotify account migration. No hosted backend or paid migration service.

## Scope
- Liked songs, saved albums, followed artists, and playlists.
- Source account remains unchanged. Preview destination changes before writing.
- Preserve playlist order and intentional duplicates; report unavailable items and distinguish copies from following originals.
- Resume interrupted transfers without duplicating work.

## Plan
1. Verify current Spotify API endpoints, scopes, app-mode limits, pagination and OAuth requirements.
2. Build a local TypeScript app with a loopback browser UI and independent OAuth sessions. Verify the accounts differ. Keep tokens and user data local and out of Git.
3. Implement paginated read-only inventory and migration preview.
4. Implement destination writes with confirmation, rate limiting and a resumable local journal.
5. Test mocked responses, then a disposable playlist on two authorized real accounts before full migration.

## Status
Project initiated. Next: API contract and application scaffold. No Spotify account changes yet.
