/* Garmin sync, through the person's own go-between (garmin-relay/ on their Cloudflare Worker).
   The address and Garmin key stay on this device and aren't in backups. The key is only sent to the go-between, which
   passes it to Garmin. Garmin places no limit on keeping your own data, so these runs are saved like imported files. */
import * as C from './core.js';
import {get,put} from './store.js';
import {runFromFit,unzip} from './fit.js';
export let T={}; // {url,key,on,synced,seen:[ids already dealt with, so a deleted run stays deleted]}
const save=()=>put('kv','garmin',T);
export const connected=()=>!!T.on;
export async function init(){T=await get('kv','garmin')||{}}
export class GarminError extends Error{}
const WHY={key:'Garmin refused the key. Check you copied all of it, or make a new one if it has expired.',busy:'Garmin is limiting requests. Try again later.',
  token:"Garmin's reply wasn't what the go-between expected.",garmin:'Garmin had a problem. Try again later.'};
async function call(path){
  let r;try{r=await fetch(T.url+path,{headers:{Authorization:`Bearer ${T.key}`},signal:AbortSignal.timeout(30000)})}
  catch{throw new GarminError(navigator.onLine===false?"You're offline.":"Couldn't reach the go-between. Check its address and your connection.")}
  if(r.ok)return r;
  const code=(await r.json().catch(()=>null))?.error,e=new GarminError(WHY[code]||"That address isn't answering like the go-between. Check the address.");
  e.code=code||'unknown';throw e;
}
/** Tidies what was typed into a base address, or null. */
export function address(s){
  s=s.trim();if(!/^https?:\/\//i.test(s))s='https://'+s;
  try{const u=new URL(s);return (u.protocol==='https:'||u.hostname==='localhost')&&(u.hostname.includes('.')||u.hostname==='localhost')?u.origin:null}catch{return null}
}
/** Remembers the address while the person goes off to get a key. */
export async function remember(url){T.url=url;await save()}
/** Checks the address and key work before keeping them. A failed change leaves a working connection as it was. */
export async function connect(url,key){
  const was={url:T.url,key:T.key};
  Object.assign(T,{url,key});
  try{await runs()}catch(e){Object.assign(T,was);throw e}
  T.on=true;await save();
}
export async function disconnect(){T={seen:T.seen};await save()}
async function runs(){
  const list=await (await call('/runs?from='+C.addDays(C.ymd(),-90))).json().catch(()=>null);
  if(!Array.isArray(list)){const e=new GarminError("That address isn't answering like the go-between. Check the address.");e.code='unknown';throw e}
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
