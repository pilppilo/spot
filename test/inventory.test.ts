import { test } from "node:test";
import assert from "node:assert/strict";
import { apiPath, collect, preview } from "../src/inventory.ts";
import type { Inventory } from "../src/inventory.ts";

test("pagination follows next and preserves order", async () => {
  const result = await collect<number>(async path => path.endsWith("offset=1") ? {items:[2],next:null} : {items:[1],next:"https://api.spotify.com/v1/me/tracks?offset=1"}, "/v1/me/tracks");
  assert.deepEqual(result,[1,2]);
});
test("reject non-Spotify requests and loops", async () => {
  assert.throws(() => apiPath("https://example.com/v1/me"));
  await assert.rejects(collect(async () => ({items:[],next:"https://api.spotify.com/v1/me/tracks"}), "/v1/me/tracks"), /Repeated/);
});
test("preview separates copies and follows, preserves playlist repeats", () => {
  const track = {uri:"spotify:track:a"};
  const base: Inventory = {accountId:"a",tracks:[track,track,null],albums:[],artists:[],playlists:[{playlist:{id:"p",uri:"spotify:playlist:p",name:"p",owner:{id:"a"},collaborative:false},contents:[track,track],reason:null}]};
  const result = preview(base,{accountId:"b",tracks:[],albums:[],artists:[],playlists:[]});
  assert.deepEqual(result.tracks,{uris:["spotify:track:a"],unavailable:1});
  assert.equal(result.playlists[0].contents?.length,2);
  assert.throws(() => preview(base,base), /different/);
});
