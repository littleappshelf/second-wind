import test from 'node:test';import assert from 'node:assert/strict';
import * as C from './core.js';import {review,rowsOf,stepsRun} from './review.js';
const V=45,NOW=Date.now(),I=C.zonePace('interval',V),E=C.zonePace('easy',V),mid=z=>(z[0]+z[1])/2;
const at=(m,p,x={})=>({id:'a',start:NOW-36e5,m,s:m/1000*p,vdot:V,...x});
const track=(m,paces)=>{const pts=[[0,0,0,null,0,0,0,null]];let s=0;for(let d=10;d<=m;d+=10){s+=paces[Math.min(paces.length-1,Math.floor((d-1)/m*paces.length))]/100;pts.push([s*1000,0,0,null,d,s,0,null])}return pts};
const W={id:'w',type:'quality',steps:[{dist:1600,zone:'easy'},{repeat:6,steps:[{dist:800,zone:'interval'},{time:120,zone:'easy'}]},{dist:1600,zone:'easy'}]};
const sets=(ps,make)=>{const l=[[0,1600,600]];ps.forEach((p,i)=>l.push([1+i*2,800,p*.8],[2+i*2,300,120]));if(ps.length===6)l.push([13,1600,600]);return l};
const go=(run,o={})=>{const x=review({run,goal:'10k',vdot:V,u:'km',...o});assert.ok(x.title&&x.lines.length&&x.lines.length<5);assert.doesNotMatch(x.title+x.lines.join(' '),/NaN|undefined|null|Infinity|–:––/);return x.title+' | '+x.lines.join(' ')};
const live=ps=>at(10000,330,{marks:{w:'w',list:sets(ps)}});
test('intervals on the phone',()=>{
  const m=mid(I);
  assert.match(go(live([m,m,m,m,m,m]),{w:W}),/^Right on target \| All 6 intervals were on target.*barely changed/);
  assert.match(go(live([m,m,m,m,m,I[1]*1.08]),{w:W}),/hit 5 of 6 intervals on target, with 1 too slow.*slowed from/);
  assert.match(go(live([m,m,m]),{w:W}),/^Cut short \| You finished 3 of 6 intervals/);
  assert.match(go(live([]),{w:W}),/didn't finish any of the 6/);
  assert.match(go(at(10000,330,{marks:{w:'other',list:sets([m])}}),{w:W}),/^Run done/); // steps of some other workout are ignored
});
test('laps from a watch are matched to the plan, or left out',()=>{
  const rows=rowsOf(W.steps);assert.deepEqual(rows,[0,1,2,1,2,1,2,1,2,1,2,1,2,4]);
  const m=mid(I),laps=sets([m,m,m,m,m,m]).map(([i,a,s])=>[rows[i],a,s]);
  laps.splice(0,1,[0,1000,375],[0,600,225]); // the watch's own kilometre lap
  assert.equal(stepsRun({laps},W).length,14);assert.match(go(at(10000,330,{laps}),{w:W}),/All 6 intervals were on target/);
  assert.equal(stepsRun({laps:laps.map(([i,a,s])=>[i,a*2,s*2])},W),null);
  assert.equal(stepsRun({laps:[[0,2000,600],[3,900,300],[4,800,300]]},W),null);
});
test('easy days and planned distance',()=>{
  const w={id:'e',type:'easy',steps:[{dist:6000,zone:'easy'}]};
  assert.match(go(at(6000,mid(E)),{w}),/^Nicely controlled.*covered the planned 6 km/);
  assert.match(go(at(6000,E[0]*.9),{w}),/^Quick for an easy day/);
  assert.match(go(at(4000,mid(E)),{w}),/^Shorter than planned \| You did 4 km of the planned 6 km/);
  assert.match(go(at(6000,mid(E),{feel:5}),{w}),/sign of tiredness/);
  const walk={id:'k',type:'easy',steps:[{repeat:8,steps:[{time:60,zone:'easy'},{time:120,zone:'walk'}]}]};
  assert.doesNotMatch(go(at(2500,576),{w:walk}),/easy pace|target/);
});
test('pacing',()=>{
  const f=(p,x)=>go(at(8000,330,x),{pts:track(8000,p)});
  assert.match(f([300,330,340,350]),/^Quick start, slower finish.*5:00 \/km.*5:50 \/km/);
  assert.match(f([340,335,320,310]),/^Strong finish/);assert.match(f([330]),/^Well paced/);
  assert.match(f([300,330,340,350],{climb:200}),/hills may/);
  assert.doesNotMatch(f([330,300,360,310]),/started too fast|steady pace/);
});
test('races, history and odd runs',()=>{
  const w={id:'r',type:'race',steps:[{dist:10000,zone:'race'}]},p=C.predict(V,10000);
  assert.match(go(at(10050,1,{s:p-60}),{w}),/^Faster than predicted/);assert.match(go(at(10050,1,{s:p}),{w}),/^Raced to your fitness/);assert.match(go(at(10050,1,{s:p+90}),{w}),/^Race done/);
  const runs=[5,9,14].map(d=>({id:'p'+d,start:NOW-d*864e5,m:5000,s:1700}));
  assert.match(go(at(8000,340),{runs}),/longest run in six weeks/);assert.match(go(at(2000,377,{vdot:undefined}),{runs,vdot:null}),/slower than your 5:40/);
  assert.match(go(at(300,400)),/^Run done/);assert.match(go(at(5000,340),{u:'mi'}),/\/mi/);
});
test('every workout in every plan gets a sensible review',()=>{
  for(const goal of Object.keys(C.GOALS))for(const vdot of [null,V]){
    const plan=C.makePlan({goal,km:30,days:[0,2,4,6],longDay:6,vdot,start:C.ymd(),units:'km',comeback:'race'});
    for(const w of plan.workouts){const t=C.totals(w.steps,vdot,goal),flat=C.flatten(w.steps),marks={w:w.id,list:flat.map((s,i)=>[i,C.stepDist(s,vdot,goal),C.stepTime(s,vdot,goal)])};
      const x=go({id:'z',start:NOW,m:t.m,s:t.s,vdot,marks},{w,goal,vdot});
      assert.doesNotMatch(x,/too (fast|slow)|Shorter|Cut short|Quick for/,goal+' '+w.title+': '+x)}
  }
});
