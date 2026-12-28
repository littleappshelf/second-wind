import test from 'node:test';
import assert from 'node:assert/strict';

const PASS='abcde-fghjk-mnpqr-stuvw',KEY='secret-key';
/** A fresh Worker and a pretend Garmin. */
async function setup(over={}){
  const relay=(await import('./garmin-relay.js?'+Math.random())).default,calls=[],g={token:()=>Response.json({access_token:'tok1'}),good:'tok1',...over};
  globalThis.fetch=async(url,o={})=>{
    const u=new URL(url),a=o.headers.Authorization;calls.push(u.pathname+u.search);
    assert.equal(u.origin,'https://personal.connectapi.garmin.com');
    if(u.pathname.endsWith('/token')){assert.equal(o.method,'POST');return a===`ApiKey ${KEY}`?g.token():new Response('',{status:401})}
    if(a!==`Bearer ${g.good}`)return new Response('',{status:401});
    if(g.status)return new Response('',{status:g.status});
    if(u.pathname.startsWith('/activitylist'))return Response.json([{activityId:11,activityName:'Private',startLatitude:1,ownerFullName:'Someone',activityType:{typeId:1,typeKey:'running'}},{activityId:12,activityType:{typeId:18,typeKey:'treadmill_running',parentTypeId:1}},{activityId:13,activityType:{typeId:2,typeKey:'cycling',parentTypeId:17}}]);
    if(u.pathname==='/activity-service/activity/11')return Response.json({activityTypeDTO:{typeId:1,typeKey:'running',parentTypeId:17}});
    if(u.pathname==='/activity-service/activity/13')return Response.json({activityTypeDTO:{typeId:2,typeKey:'cycling',parentTypeId:17}});
    if(u.pathname==='/download-service/files/activity/11')return new Response('zipbytes');
    return new Response('',{status:404});
  };
  const ask=async(path,{pass=PASS,method='GET',env={}}={})=>{const r=await relay.fetch(new Request('https://x.workers.dev'+path,{method,headers:pass?{Authorization:`Bearer ${pass}`}:{}}),{GARMIN_KEY:KEY,APP_PASSWORD:PASS,...env});return {status:r.status,h:r.headers,text:await r.text()}};
  return {ask,calls,g};
}
test('lists runs only, with nothing personal in the reply',async()=>{
  const {ask,calls}=await setup(),r=await ask('/runs?from=2026-10-01');
  assert.equal(r.status,200);assert.deepEqual(JSON.parse(r.text),[{id:'11',type:'running'},{id:'12',type:'treadmill_running'}]);
  assert.equal(r.h.get('access-control-allow-origin'),'https://88k7d2cw27-spec.github.io');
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
test('needs the password before Garmin is asked for anything',async()=>{
  const {ask,calls}=await setup();
  for(const pass of ['',null,'wrong',PASS+'x',PASS.slice(1),KEY])for(const p of ['/runs?from=2026-10-01','/runs/11']){const r=await ask(p,{pass});assert.equal(r.status,401);assert.equal(JSON.parse(r.text).error,'password')}
  assert.equal(calls.length,0);
  for(const env of [{APP_PASSWORD:''},{APP_PASSWORD:'short'},{APP_PASSWORD:undefined},{GARMIN_KEY:undefined}])assert.equal(JSON.parse((await ask('/runs/11',{pass:env.APP_PASSWORD||'',env})).text).error,'setup');
  assert.equal(calls.length,0);
  const s=await ask('/',{pass:null});assert.match(s.text,/GARMIN_KEY: set/);assert.ok(!s.text.includes(KEY)&&!s.text.includes(PASS));
  const o=await ask('/runs/11',{pass:null,method:'OPTIONS'});assert.equal(o.status,204);assert.equal(o.h.get('access-control-allow-headers'),'Authorization');
  assert.equal((await ask('/runs/11',{method:'POST'})).status,405);
});
test('renews an old token, and explains what went wrong',async()=>{
  const a=await setup();await a.ask('/runs?from=2026-10-01');a.g.good='tok2';a.g.token=()=>new Response('"tok2"');
  assert.equal((await a.ask('/runs?from=2026-10-01')).status,200);
  const err=async(over,env)=>{const x=await setup(over),r=await x.ask('/runs?from=2026-10-01',{env});assert.ok(r.status>=500);return JSON.parse(r.text).error};
  assert.equal(await err({},{GARMIN_KEY:'expired'}),'key');
  assert.equal(await err({good:'never'}),'key');
  assert.equal(await err({status:429}),'busy');
  assert.equal(await err({status:500}),'garmin');
  assert.equal(await err({token:()=>new Response('<html> no </html>')}),'token');
});
