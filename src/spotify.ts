import { randomBytes, createHash } from "node:crypto";
import { apiPath } from "./inventory.ts";
export const scopes = "user-read-private user-library-read user-follow-read playlist-read-private playlist-read-collaborative";
export const writeScopes = "user-library-modify user-follow-modify playlist-modify-private playlist-modify-public";
export type Token = { access_token: string; refresh_token?: string; expires_in: number; expiresAt: number };
export function authorize(clientId: string, redirect: string, role: "source"|"destination") {
  const verifier = randomBytes(48).toString("base64url"), state = randomBytes(32).toString("base64url");
  const params = new URLSearchParams({client_id:clientId,response_type:"code",redirect_uri:redirect,state,code_challenge_method:"S256",code_challenge:createHash("sha256").update(verifier).digest("base64url"),scope:scopes+(role==="destination"?" "+writeScopes:""),show_dialog:"true"});
  return {state, verifier, url:"https://accounts.spotify.com/authorize?"+params};
}
async function token(params: URLSearchParams): Promise<Token> {
  const response=await fetch("https://accounts.spotify.com/api/token",{method:"POST",body:params,redirect:"error"});
  if(!response.ok) throw new Error("Spotify authorization failed: "+response.status);
  const value=await response.json() as Token;
  return {...value,expiresAt:Date.now()+value.expires_in*1000};
}
export function exchange(clientId:string,redirect:string,code:string,verifier:string) {
  return token(new URLSearchParams({grant_type:"authorization_code",client_id:clientId,redirect_uri:redirect,code,code_verifier:verifier}));
}
export class SpotifyError extends Error {
  status:number;
  constructor(status:number){super("Spotify API returned "+status);this.status=status;}
}
export class Spotify {
  clientId:string; credential:Token;
  constructor(clientId:string,credential:Token){this.clientId=clientId;this.credential=credential;}
  async request(method:string,path:string,body?:unknown):Promise<unknown> {
    for(let attempt=0;attempt<5;attempt++){
      if(Date.now()+30000>=this.credential.expiresAt && this.credential.refresh_token){
        const previous=this.credential.refresh_token;
        this.credential=await token(new URLSearchParams({grant_type:"refresh_token",client_id:this.clientId,refresh_token:previous}));
        this.credential.refresh_token??=previous;
      }
      const result=await fetch("https://api.spotify.com"+apiPath(path),{method,headers:{Authorization:"Bearer "+this.credential.access_token,...(body===undefined?{}:{"Content-Type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body),redirect:"error"});
      if(result.status===429 && attempt<4){const seconds=Number(result.headers.get("retry-after")??"1");if(!Number.isFinite(seconds)||seconds<0||seconds>120)throw new SpotifyError(429);await new Promise(r=>setTimeout(r,seconds*1000));continue;}
      if(!result.ok)throw new SpotifyError(result.status);
      const raw=await result.text();return raw?JSON.parse(raw):null;
    }
    throw new SpotifyError(429);
  }
  get=(path:string)=>this.request("GET",path);
  put=(path:string,body?:unknown)=>this.request("PUT",path,body);
  post=(path:string,body:unknown)=>this.request("POST",path,body);
}
