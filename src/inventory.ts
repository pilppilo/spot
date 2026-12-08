export type Page<T> = { items: T[]; next: string | null };
export type Get = (path: string) => Promise<unknown>;
type Entity = { uri?: string; is_local?: boolean };
type Playlist = { id: string; uri: string; name: string; owner: { id: string }; collaborative: boolean };

export function apiPath(input: string): string {
  const url = new URL(input, "https://api.spotify.com/v1/");
  if (url.origin !== "https://api.spotify.com" || !url.pathname.startsWith("/v1/") || url.username || url.password) throw new Error("Invalid Spotify API URL");
  return url.pathname + url.search;
}

export async function collect<T>(get: Get, path: string, cursorKey?: string): Promise<T[]> {
  const results: T[] = [];
  const seen = new Set<string>();
  let next: string | null = apiPath(path);
  while (next !== null) {
    if (seen.has(next)) throw new Error("Repeated pagination URL");
    seen.add(next);
    const response = await get(next) as Record<string, unknown>;
    const page = (cursorKey ? response[cursorKey] : response) as Page<T>;
    if (!page || !Array.isArray(page.items) || !(page.next === null || typeof page.next === "string")) throw new Error("Invalid page");
    results.push(...page.items);
    next = page.next === null ? null : apiPath(page.next);
  }
  return results;
}

export async function inventory(get: Get) {
  const profile = await get("/v1/me") as { id?: string };
  if (!profile.id) throw new Error("Account ID unavailable");
  const tracks = await collect<{ track: Entity | null }>(get, "/v1/me/tracks");
  const albums = await collect<{ album: Entity | null }>(get, "/v1/me/albums");
  const artists = await collect<Entity>(get, "/v1/me/following?type=artist", "artists");
  const playlists = await collect<Playlist>(get, "/v1/me/playlists");
  const playlistDetails = [];
  for (const playlist of playlists) {
    if (playlist.owner.id !== profile.id && !playlist.collaborative) {
      playlistDetails.push({ playlist, contents: null, reason: "Not owned or collaborative" });
      continue;
    }
    try {
      const rows = await collect<{ item?: Entity | null; track?: Entity | null }>(get, "/v1/playlists/" + encodeURIComponent(playlist.id) + "/items");
      playlistDetails.push({ playlist, contents: rows.map(row => row.item ?? row.track ?? null), reason: null });
    } catch (error) {
      if (![403,404].includes((error as {status?:number}).status ?? 0)) throw error;
      playlistDetails.push({playlist, contents:null, reason:"Playlist items inaccessible"});
    }
  }
  return { accountId: profile.id, tracks: tracks.map(x => x.track), albums: albums.map(x => x.album), artists, playlists: playlistDetails };
}

export type Inventory = Awaited<ReturnType<typeof inventory>>;
export function preview(source: Inventory, destination: Inventory) {
  if (source.accountId === destination.accountId) throw new Error("Select different Spotify accounts");
  const missing = (a: (Entity | null)[], b: (Entity | null)[]) => {
    const existing = new Set(b.map(x => x?.uri));
    const valid = a.filter(x => x?.uri && !x.is_local && !x.uri.startsWith("spotify:local:"));
    return { uris: [...new Set(valid.map(x => x!.uri!))].filter(uri => !existing.has(uri)), unavailable: a.length - valid.length };
  };
  return { tracks: missing(source.tracks, destination.tracks), albums: missing(source.albums, destination.albums), artists: missing(source.artists, destination.artists), playlists: source.playlists.map(p => ({ playlist: p.playlist, action: p.contents === null ? "consider-follow" : "copy", contents: p.contents, reason: p.reason })) };
}
