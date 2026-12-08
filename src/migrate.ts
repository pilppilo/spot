import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { collect, preview } from "./inventory.ts";
import type { Inventory } from "./inventory.ts";
import type { Spotify } from "./spotify.ts";
type Journal = { copies: Record<string,string>; completed: string[] };
const groups = <T>(items:T[], size:number):T[][] => Array.from({length:Math.ceil(items.length/size)},(_,i)=>items.slice(i*size,(i+1)*size));
export function prefixMatches(actual:string[], wanted:string[]):boolean{return actual.length<=wanted.length && actual.every((v,i)=>v===wanted[i]);}
export async function migrate(source:Inventory,destination:Inventory,client:Pick<Spotify,"get"|"put"|"post">,onProgress:(s:string)=>void=()=>{}) {
  const plan=preview(source,destination);
  const hash=createHash("sha256").update(JSON.stringify([source.accountId,destination.accountId])).digest("hex");
  const file="data/"+hash+".json";
  await mkdir("data",{recursive:true,mode:0o700});
  let journal:Journal;
  try{journal=JSON.parse(await readFile(file,"utf8"));}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;journal={copies:{},completed:[]};}
  const save=async()=>{await writeFile(file+".tmp",JSON.stringify(journal,null,2),{mode:0o600});await rename(file+".tmp",file);};
  const live=await client.get("/v1/me") as {id:string};
  if(live.id!==destination.accountId)throw new Error("Destination account changed");
  for(const [kind, items] of Object.entries({tracks:plan.tracks,albums:plan.albums,artists:plan.artists})){
    for(const batch of groups(items.uris,40)){
      await client.put("/v1/me/library?"+new URLSearchParams({uris:batch.join(",")}));
      onProgress(kind+": saved "+batch.length);
    }
  }
  for(const p of plan.playlists){
    const key=p.playlist.id;
    if(p.action==="consider-follow"){
      if(!destination.playlists.some(d=>d.playlist.id===key))await client.put("/v1/me/library?"+new URLSearchParams({uris:p.playlist.uri}));
      onProgress("Followed original: "+p.playlist.name);continue;
    }
    const desired=(p.contents??[]).flatMap(x=>x?.uri&&!x.is_local&&/^spotify:(track|episode):/.test(x.uri)?[x.uri]:[]);
    const marker="Spot import "+hash.slice(0,12)+":"+key;
    let id=journal.copies[key];
    if(!id){
      const current=await collect<{id:string;description?:string;owner:{id:string}}>(client.get,"/v1/me/playlists");
      const matches=current.filter(x=>x.owner.id===destination.accountId&&x.description===marker);
      if(matches.length>1)throw new Error("Multiple matching playlist copies; inspect destination");
      if(matches.length===1)id=matches[0].id;
      else{
        const created=await client.post("/v1/me/playlists",{name:p.playlist.name,public:false,description:marker}) as {id?:string};
        if(!created.id)throw new Error("Playlist creation not confirmed; retry preview");
        id=created.id;
      }
      journal.copies[key]=id;await save();
    }
    const rows=await collect<{item?:{uri?:string};track?:{uri?:string}}>(client.get,"/v1/playlists/"+encodeURIComponent(id)+"/items");
    const actual=rows.map(x=>x.item?.uri??x.track?.uri??"");
    if(!prefixMatches(actual,desired))throw new Error("Destination playlist changed: "+p.playlist.name+"; refusing to overwrite");
    for(const batch of groups(desired.slice(actual.length),100)){
      // Do not retry ambiguous writes. On restart, the destination prefix determines progress.
      await client.post("/v1/playlists/"+encodeURIComponent(id)+"/items",{uris:batch});
      onProgress(p.playlist.name+": added "+batch.length);
    }
    if(!journal.completed.includes(key))journal.completed.push(key);await save();
    onProgress("Copied "+p.playlist.name+" ("+desired.length+" items; "+((p.contents?.length??0)-desired.length)+" unavailable skipped)");
  }
  return journal;
}
