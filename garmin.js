/* Garmin sync, through the person's own go-between (garmin-relay/ on their Cloudflare Worker).
   The address and Garmin key stay on this device and aren't in backups. The key is only sent to the go-between, which
   passes it to Garmin. Garmin places no limit on keeping your own data, so these runs are saved like imported files. */
import * as C from './core.js';
import {get,put} from './store.js';
import {unzip} from './fit.js';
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
/** Fetches one run and saves it. Says what became of it: added, here (already), or unreadable, with the reason why:
    none (Garmin has no file), empty, still (no distance), sport or damaged. */
async function bring(id,{read,add}){
  let r=null,why='empty';
  try{
    const b=new Uint8Array(await (await call('/runs/'+id)).arrayBuffer());
    for(const [,x] of b[0]===0x50&&b[1]===0x4b?await unzip(b):[['',b]])r??=read(x,{trust:true,why:w=>why=w});
  }catch(e){if(e instanceof GarminError&&e.code!=='missing')throw e;why=e instanceof GarminError?'none':'damaged';console.warn(e)}
  if(!r)return {what:'unreadable',why};
  return {what:connected()&&await add(r)?'added':'here',start:r.start,m:r.m};
}
let busy=null;
const alone=job=>busy??=job().finally(()=>busy=null);
/** Fetches runs from the last 90 days that haven't been seen. read(bytes) makes sense of a file; add(run) saves
    one and returns false when it was already here. */
export const sync=how=>alone(async()=>{
  let n=0;
  const seen=new Set(T.seen);
  for(const {id} of (await runs()).filter(a=>/^\d+$/.test(a.id)&&!seen.has(a.id))){
    let x;try{x=await bring(id,how)}catch(e){e.added=n;throw e} // the rest are picked up next time
    if(!connected())return n; // disconnected while this was loading
    if(x.what==='added')n++;
    await note(id,x.what);
  }
  T.synced=Date.now();await save();
  return n;
});
const TRIES=20;
/** A run Garmin hasn't finished preparing can't be read yet, so it is tried again on later syncs before giving up. */
async function note(id,what){
  const bad={...T.bad};
  if(what==='unreadable'&&(bad[id]=(bad[id]||0)+1)<TRIES){T.bad=bad;return save()}
  delete bad[id];T.bad=bad;T.seen=[...(T.seen||[]).filter(x=>x!==id),id].slice(-1000);await save();
}
/** Looks again at Garmin's five newest runs, seen or not, and says what became of each. */
export const recheck=async how=>{
  await busy?.catch(()=>{});
  return alone(async()=>{
    const list=(await runs()).filter(a=>/^\d+$/.test(a.id)).sort((a,b)=>b.id-a.id).slice(0,5),out=[];
    for(const {id} of list){const x=await bring(id,how);if(!connected())break;await note(id,x.what);out.push(x)}
    return out;
  });
};
