/* Garmin sync, through the person's own go-between (garmin-relay.js on their Cloudflare Worker).
   The address and password stay on this device and aren't in backups. Garmin places no limit on keeping your own data,
   so these runs are saved like imported files. */
import * as C from './core.js';
import {get,put} from './store.js';
import {runFromFit,unzip} from './fit.js';
export let T={}; // {url,pass,on,synced,seen:[ids already dealt with, so a deleted run stays deleted]}
const save=()=>put('kv','garmin',T);
export const connected=()=>!!T.on;
const LETTERS='abcdefghjkmnpqrstuvwxyz'; // no i, l or o, which are easy to mistype
export async function init(){T=await get('kv','garmin')||{}}
/** The password to type into Cloudflare. Made once, then kept so the page can be left and reopened. */
export async function password(){
  if(!T.pass){const x=[];while(x.length<20){const [b]=crypto.getRandomValues(new Uint8Array(1));if(b<LETTERS.length*11)x.push(LETTERS[b%LETTERS.length])}T.pass=x.join('').replace(/(.{5})(?=.)/g,'$1-');await save()}
  return T.pass;
}
export class GarminError extends Error{}
const WHY={password:"The password doesn't match APP_PASSWORD in Cloudflare.",setup:'The go-between is missing a secret. Check GARMIN_KEY and APP_PASSWORD in Cloudflare.',
  key:'Garmin refused the key. It may have expired. Make a new one and update GARMIN_KEY in Cloudflare.',busy:'Garmin is limiting requests. Try again later.',
  token:"Garmin's reply wasn't what the go-between expected.",garmin:'Garmin had a problem. Try again later.'};
async function call(path){
  let r;try{r=await fetch(T.url+path,{headers:{Authorization:`Bearer ${T.pass}`},signal:AbortSignal.timeout(30000)})}
  catch{throw new GarminError(navigator.onLine===false?"You're offline.":"Couldn't reach the go-between. Check its address and your connection.")}
  if(r.ok)return r;
  const code=(await r.json().catch(()=>null))?.error,e=new GarminError(WHY[code]||"That address isn't answering like the go-between. Check the address and the code in Cloudflare.");
  e.code=code||'unknown';throw e;
}
/** Tidies what was typed into a base address, or null. */
export function address(s){
  s=s.trim();if(!/^https?:\/\//i.test(s))s='https://'+s;
  try{const u=new URL(s);return (u.protocol==='https:'||u.hostname==='localhost')&&(u.hostname.includes('.')||u.hostname==='localhost')?u.origin:null}catch{return null}
}
export async function connect(url,pass){
  Object.assign(T,{url,pass,on:false});await save();
  await runs();T.on=true;await save();
}
export async function disconnect(){T={seen:T.seen};await save()}
async function runs(){
  const list=await (await call('/runs?from='+C.addDays(C.ymd(),-90))).json().catch(()=>null);
  if(!Array.isArray(list)){const e=new GarminError("That address isn't answering like the go-between. Check the address and the code in Cloudflare.");e.code='unknown';throw e}
  return list;
}
let busy=null;
/** Fetches runs from the last 90 days that haven't been seen. add(run) saves one and returns false when it was already here. */
export const sync=add=>busy??=run(add).finally(()=>busy=null);
async function run(add){
  let n=0;
  const seen=new Set(T.seen),list=(await runs()).filter(a=>/^\d+$/.test(a.id)&&!seen.has(a.id));
  for(const {id} of list){
    let bytes;
    try{bytes=await (await call('/runs/'+id)).arrayBuffer()}
    catch(e){if(e.code==='missing'){await done(id);continue}e.added=n;throw e} // the rest are picked up next time
    if(!connected())return n; // disconnected while this was loading
    let r=null;
    try{for(const [name,b] of await unzip(bytes))if(/\.fit$/i.test(name))r??=runFromFit(b)}catch(e){console.warn(e)}
    if(r&&await add(r))n++;
    await done(id);
  }
  T.synced=Date.now();await save();
  return n;
}
async function done(id){T.seen=[...T.seen||[],id].slice(-1000);await save()}
