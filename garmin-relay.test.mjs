import test from 'node:test';
import assert from 'node:assert/strict';

const KEY='secret-key';
/** A fresh Worker and a pretend Garmin. */
async function setup(over={}){
  const relay=(await import('./garmin-relay/worker.js?'+Math.random())).default,calls=[],g={token:()=>Response.json({access_token:'tok1'}),good:'tok1',...over};
  globalThis.fetch=async(url,o={})=>{
    const u=new URL(url),a=o.headers.Authorization;calls.push(u.pathname+u.search);
    assert.equal(u.origin,'https://personal.connectapi.garmin.com');
    if(u.pathname.endsWith('/token')){assert.equal(o.method,'POST');return a===`ApiKey ${KEY}`?g.token():new Response('',{status:401})}
    if(a!==`Bearer ${g.good}`)return new Response('',{status:401});
    if(g.status)return new Response('',{status:g.status});
    if(u.pathname.startsWith('/activitylist'))return Response.json([{activityId:11,activityName:'Private',startLatitude:1,ownerFullName:'Someone',activityType:{typeId:1,typeKey:'running'}},{activityId:12,distance:2000,duration:755.2,activityType:{typeId:18,typeKey:'treadmill_running',parentTypeId:1}},{activityId:13,activityType:{typeId:2,typeKey:'cycling',parentTypeId:17}}]);
    if(u.pathname==='/activity-service/activity/11')return Response.json({activityTypeDTO:{typeId:1,typeKey:'running',parentTypeId:17}});
    if(u.pathname==='/activity-service/activity/13')return Response.json({activityTypeDTO:{typeId:2,typeKey:'cycling',parentTypeId:17}});
    if(u.pathname==='/download-service/files/activity/11')return new Response('zipbytes');
    return new Response('',{status:404});
  };
  const ask=async(path,{key=KEY,method='GET'}={})=>{const r=await relay.fetch(new Request('https://x.workers.dev'+path,{method,headers:key?{Authorization:`Bearer ${key}`}:{}}),{});return {status:r.status,h:r.headers,text:await r.text()}};
  return {ask,calls,g};
}
test('lists runs only, with nothing personal in the reply',async()=>{
  const {ask,calls}=await setup(),r=await ask('/runs?from=2026-10-01');
  assert.equal(r.status,200);assert.deepEqual(JSON.parse(r.text),[{id:'11',type:'running',m:0,s:0},{id:'12',type:'treadmill_running',m:2000,s:755.2}]);
  assert.equal(r.h.get('access-control-allow-origin'),'https://littleappshelf.github.io');
  assert.match(calls[1],/startDate=2026-10-01/);
  await ask('/runs?from=2026-10-01');assert.equal(calls.filter(c=>c.endsWith('/token')).length,1,'token is reused');
});
test('hands over run files and refuses other activities',async()=>{
  const {ask,calls}=await setup();
  assert.equal((await ask('/runs/11')).text,'zipbytes');
  assert.equal((await ask('/runs/13')).status,404);assert.ok(!calls.includes('/download-service/files/activity/13'));
  for(const p of ['/sleep-service/sleep/dailySleep','/runs/11/../../sleep','/runs/abc','/runs?from=x','/runs?from=2026-01-01%26x'])assert.ok((await ask(p)).status>=400,p);
  assert.ok(!calls.some(c=>/sleep/.test(c)));
});
test('needs a key, and never reuses one person\'s token for another key',async()=>{
  const {ask,calls}=await setup();
  for(const key of ['',null,'two words']){const r=await ask('/runs/11',{key});assert.equal(r.status,401);assert.equal(JSON.parse(r.text).error,'key')}
  assert.equal(calls.length,0);
  assert.equal((await ask('/runs/11')).status,200);
  const r=await ask('/runs/11',{key:'wrong'});assert.equal(r.status,502);assert.equal(JSON.parse(r.text).error,'key');
  const s=await ask('/',{key:null});assert.match(s.text,/is running/);
  const o=await ask('/runs/11',{key:null,method:'OPTIONS'});assert.equal(o.status,204);assert.equal(o.h.get('access-control-allow-headers'),'Authorization');
  assert.equal((await ask('/runs/11',{method:'POST'})).status,405);
});
test('renews an old token, and explains what went wrong',async()=>{
  const a=await setup();await a.ask('/runs?from=2026-10-01');a.g.good='tok2';a.g.token=()=>new Response('"tok2"');
  assert.equal((await a.ask('/runs?from=2026-10-01')).status,200);
  const err=async(over,key)=>{const x=await setup(over),r=await x.ask('/runs?from=2026-10-01',{key});assert.ok(r.status>=500);return JSON.parse(r.text).error};
  assert.equal(await err({},'expired'),'key');
  assert.equal(await err({good:'never'}),'key');
  assert.equal(await err({status:429}),'busy');
  assert.equal(await err({status:500}),'garmin');
  assert.equal(await err({token:()=>new Response('<html> no </html>')}),'token');
});
