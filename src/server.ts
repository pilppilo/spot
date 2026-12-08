import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { authorize, exchange, Spotify } from "./spotify.ts";
import { inventory, preview } from "./inventory.ts";
import type { Inventory } from "./inventory.ts";
import { migrate } from "./migrate.ts";
const clientId=process.env.SPOTIFY_CLIENT_ID;
if(!clientId)throw new Error("Set SPOTIFY_CLIENT_ID first");
const origin="http://127.0.0.1:8888", redirect=origin+"/callback";
const csrf=randomBytes(32).toString("hex");
type Role="source"|"destination";
const clients:Partial<Record<Role,Spotify>>={};
const accounts:Partial<Record<Role,string>>={};
const pending=new Map<string,{role:Role;verifier:string;expires:number}>();
let snapshots:{source:Inventory;destination:Inventory}|undefined;
let busy=false, status="Connect both accounts.", logs:string[]=[];
const escape=(v:unknown)=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
function form(action:string,label:string,disabled=false){return '<form method="post" action="'+action+'"><input type="hidden" name="csrf" value="'+csrf+'"><button '+(disabled?'disabled':'')+'>'+label+'</button></form>';}
function page(){
 const plan=snapshots?preview(snapshots.source,snapshots.destination):undefined;
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Spot</title><style>body{font:16px system-ui;max-width:760px;padding:24px;margin:auto;background:#101412;color:#eee}section{border:1px solid #49534c;border-radius:12px;padding:18px;margin:16px 0}button{background:#1ed760;color:#071909;border:0;border-radius:8px;padding:12px;font-weight:bold;margin:8px 0}button:disabled{opacity:.4}li{margin:8px 0}a{color:#1ed760}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>Spot</h1><p>Local Spotify account migration</p><section><h2>Source</h2><p>'+escape(accounts.source??"Not connected")+'</p>'+form("/connect/source","Connect source",busy)+'<h2>Destination</h2><p>'+escape(accounts.destination??"Not connected")+'</p>'+form("/connect/destination","Connect destination",busy)+'</section><section><h2>Preview</h2>'+form("/preview","Scan both accounts",busy||!clients.source||!clients.destination)+(plan?'<ul>'+Object.entries({tracks:plan.tracks,albums:plan.albums,artists:plan.artists}).map(([k,v])=>'<li>'+k+': '+v.uris.length+' missing, '+v.unavailable+' unavailable</li>').join("")+plan.playlists.map(p=>'<li>'+escape(p.playlist.name)+' — '+(p.action==="copy"?'copy as private ('+(p.contents?.length??0)+' entries)':'follow original; contents inaccessible')+'</li>').join("")+'</ul>'+form("/migrate","Confirm and transfer",busy):'')+'</section><section><h2>Status</h2><p>'+escape(status)+'</p><pre>'+escape(logs.join("\n"))+'</pre><a href="/">Refresh status</a></section></html>';
}
const server=createServer(async(req,res)=>{
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","same-origin");res.setHeader("Content-Security-Policy","default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://accounts.spotify.com; frame-ancestors 'none'; base-uri 'none'");
 const back=()=>{res.writeHead(303,{Location:"/"});res.end();};
 try{
  if(req.headers.host!=="127.0.0.1:8888"){res.writeHead(403);res.end();return;}
  const url=new URL(req.url??"/",origin);
  if(req.method==="GET"&&url.pathname==="/"){res.setHeader("Content-Type","text/html; charset=utf-8");res.end(page());return;}
  if(req.method==="GET"&&url.pathname==="/callback"){
    const state=url.searchParams.get("state")??"", flow=pending.get(state);pending.delete(state);
    if(!flow||flow.expires<Date.now()||busy){res.writeHead(400);res.end("Invalid or expired sign-in");return;}
    const code=url.searchParams.get("code");if(!code)throw new Error("Spotify sign-in cancelled");
    busy=true;
    try {
    const client=new Spotify(clientId,await exchange(clientId,redirect,code,flow.verifier));
    const profile=await client.get("/v1/me") as {id:string;display_name?:string};
    clients[flow.role]=client;accounts[flow.role]=profile.id;snapshots=undefined;status="Connected "+flow.role;back();return;
    } finally { busy=false; }
  }
  if(req.method!=="POST"||req.headers.origin!==origin){res.writeHead(403,{"Content-Type":"text/plain; charset=utf-8"});res.end("Invalid request origin. Open Spot at "+origin+" and submit from its home page.");return;}
  let body="";for await(const chunk of req){body+=chunk;if(body.length>4096){res.writeHead(413);res.end();return;}}
  if(new URLSearchParams(body).get("csrf")!==csrf){res.writeHead(403);res.end();return;}
  if(busy){res.writeHead(409);res.end("Work in progress");return;}
  if(url.pathname==="/connect/source"||url.pathname==="/connect/destination"){
    const role=url.pathname.endsWith("source")?"source":"destination";
    for(const [key,value] of pending)if(value.expires<Date.now()||value.role===role)pending.delete(key);
    const auth=authorize(clientId,redirect,role);pending.set(auth.state,{role,verifier:auth.verifier,expires:Date.now()+600000});
    res.writeHead(303,{Location:auth.url});res.end();return;
  }
  if(url.pathname==="/preview"&&clients.source&&clients.destination){
    busy=true;snapshots=undefined;status="Scanning…";logs=[];back();
    try{const source=await inventory(clients.source.get),destination=await inventory(clients.destination.get);preview(source,destination);snapshots={source,destination};status="Review the preview before transferring.";}catch(e){status=String(e);}finally{busy=false;}return;
  }
  if(url.pathname==="/migrate"&&snapshots&&clients.destination){
    busy=true;status="Transferring…";logs=[];const plan=snapshots;snapshots=undefined;back();
    try{await migrate(plan.source,plan.destination,clients.destination,s=>logs.push(s));status="Transfer complete. Scan again to verify library counts.";}catch(e){status="Stopped safely: "+String(e)+". Scan again, then confirm to resume.";}finally{busy=false;}return;
  }
  res.writeHead(404);res.end("Unknown action");
 }catch(e){status=String(e);if(!res.headersSent)back();else res.end();}
});
server.listen(8888,"127.0.0.1",()=>console.log("Open "+origin));
