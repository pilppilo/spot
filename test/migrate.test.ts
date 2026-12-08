import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate, prefixMatches } from "../src/migrate.ts";
import type { Inventory } from "../src/inventory.ts";
test("resumes copies without deduping intentional repeats",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"spot-test-"));const old=process.cwd();process.chdir(dir);
 try{
 const track={uri:"spotify:track:x"};
 const source:Inventory={accountId:"src",tracks:[track],albums:[],artists:[],playlists:[{playlist:{id:"p",uri:"spotify:playlist:p",owner:{id:"src"},name:"test",collaborative:false},contents:[track,track],reason:null}]};
 const dest:Inventory={accountId:"dst",tracks:[],albums:[],artists:[],playlists:[]};
 let created=0, copied:string[]=[], fail=true;
 const client={get:async(path:string)=>path==="/v1/me"?{id:"dst"}:path==="/v1/me/playlists"?{items:[],next:null}:{items:copied.map(uri=>({item:{uri}})),next:null},put:async()=>null,post:async(path:string,body:unknown)=>{
 if(path==="/v1/me/playlists"){created++;return {id:"new"};}
 copied.push(...(body as {uris:string[]}).uris);if(fail){fail=false;throw Error("Lost response");}return {};
 }};
 await assert.rejects(migrate(source,dest,client),/Lost response/);
 await migrate(source,dest,client);
 assert.equal(created,1);assert.deepEqual(copied,[track.uri,track.uri]);
 copied.push("unexpected");await assert.rejects(migrate(source,dest,client),/refusing to overwrite/);
 }finally{process.chdir(old);await rm(dir,{recursive:true,force:true});}
});
test("playlist prefix validation rejects divergence",()=>{assert.equal(prefixMatches(["a"],["a","a"]),true);assert.equal(prefixMatches(["b"],["a"]),false);});
