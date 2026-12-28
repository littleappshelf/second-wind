// Writes the short review shown with each run. Fixed rules on the runner's own numbers; it says nothing the data can't back up.
import * as C from './core.js';

const WEEKS=42*864e5,level=s=>C.ZONES[s.zone].level,cap=s=>s[0].toUpperCase()+s.slice(1);
/** The watch file row each flattened step came from, numbered as workoutFit writes them. */
export function rowsOf(steps){
  const out=[];let n=0;
  for(const s of steps){
    if(!s.repeat){out.push(n++);continue}
    for(let i=0;i<s.repeat;i++)s.steps.forEach((_,j)=>out.push(n+j));
    n+=s.steps.length+1;
  }
  return out;
}
/** What was really run for each planned step, as [{...step,m,s}], or null when that isn't known. */
export function stepsRun(r,w){
  if(!w)return null;
  const flat=C.flatten(w.steps),full=(x,p)=>p.dist!=null?x.m/p.dist:x.s/p.time;
  let got;
  if(r.marks?.w===w.id)got=r.marks.list.filter(x=>flat[x[0]]).map(([i,m,s])=>({...flat[i],m,s}));
  else if(r.laps){
    // laps in a row with the same step number are one step, split by the watch's own auto lap
    const laps=[];for(const [i,m,s] of r.laps){const z=laps[laps.length-1];if(z?.i===i){z.m+=m;z.s+=s}else laps.push({i,m,s})}
    const want=rowsOf(w.steps),n=Math.min(laps.length,want.length);
    if(laps.some((x,k)=>k<n&&x.i!==want[k]))return null;
    got=laps.slice(0,n).map((x,k)=>({...flat[k],m:x.m,s:x.s}));
    // the watch may have been following some other workout, so the sizes have to match too
    const near=got.filter(x=>Math.abs(full(x,x)-1)<.1).length;
    if(flat.length<2||near<Math.max(2,got.length*.7))return null;
  }
  return got?.length?got.map(x=>({...x,done:full(x,x)>=.95})):null;
}
/** Seconds per km for each quarter of the distance. */
function quarters(pts){
  const end=pts[pts.length-1][4],at=[pts[0][5]];let i=1;
  for(let q=1;q<=4;q++){
    const d=end*q/4;while(i<pts.length-1&&pts[i][4]<d)i++;
    const a=pts[i-1],b=pts[i];at.push(a[5]+Math.min(1,(d-a[4])/(b[4]-a[4]||1))*(b[5]-a[5]));
  }
  return [0,1,2,3].map(q=>(at[q+1]-at[q])/(end/4)*1000);
}

/** Returns {title,lines}. runs are all saved runs, w is the planned workout this run counted as. */
export function review({run:r,pts,w,goal,vdot,u,runs=[]}){
  vdot=r.vdot??(Date.now()-r.start<WEEKS?vdot:null);
  const lines=[],titles=[],say=(t,title)=>{lines.push(t);if(title)titles.push(title)};
  const pace=p=>`${C.fmtPace(p,u)} /${u}`,range=z=>`${C.fmtPace(z[0],u)}–${C.fmtPace(z[1],u)} /${u}`,dist=m=>`${+C.fmtDist(m+.005*C.unit(u),u,1)} ${u}`;
  const avg=r.s/r.m*1000,flat=w?C.flatten(w.steps):[],allEasy=flat.length>0&&flat.every(s=>s.zone==='easy'),race=w?.type==='race';
  const hilly=r.climb/(r.m/1000)>12;

  if(race&&!allEasy&&vdot&&C.RACES[goal]&&Math.abs(r.m/C.RACES[goal]-1)<.03){
    const want=C.predict(vdot,C.RACES[goal]),d=r.s-want;
    if(Math.abs(d)<want*.01)say(`You ran ${C.fmtTime(r.s)}, right where your fitness pointed.`,'Raced to your fitness');
    else if(d<0)say(`Your fitness pointed to about ${C.fmtTime(want)}, and you ran ${C.fmtTime(r.s)}.`,'Faster than predicted');
    else say(`You ran ${C.fmtTime(r.s)}. Your fitness pointed to about ${C.fmtTime(want)}, though heat, hills and a busy course all cost time.`,'Race done');
  }

  if(race&&!lines.length&&r.m>=flat.reduce((a,s)=>a+(s.dist||0),0)*.97)say(`You finished in ${C.fmtTime(r.s)}. Well done.`,'Race done');

  // the harder parts of a workout, when the phone or watch kept them apart
  const did=race?null:stepsRun(r,w),hard=flat.filter(s=>level(s)>=3);
  const indoor=r.source==='indoor';
  let shortOfPlan=false;
  if(did&&hard.length&&!(indoor&&hard.some(s=>s.dist!=null))){
    const ran=did.filter(s=>level(s)>=3&&s.done),n=hard.length,strides=hard.every(s=>s.name==='Stride'),what=strides?'strides':'intervals';
    const zone=s=>(s.time??s.dist/4)>=45&&!indoor&&C.zonePace(s.zone,vdot,goal);
    const judged=ran.filter(zone).map(s=>{const z=zone(s),p=s.s/s.m*1000;return {p,z,off:p<z[0]*.98?-1:p>z[1]*1.02?1:0}});
    const on=judged.filter(x=>!x.off).length,fast=judged.filter(x=>x.off<0).length,slow=judged.length-on-fast;
    shortOfPlan=ran.length<n;
    if(n===1){
      const x=judged[0],name=(hard[0].name||C.ZONES[hard[0].zone].name).toLowerCase();
      if(x)say(`The ${name} part averaged ${pace(x.p)}. ${x.off?`The target was ${range(x.z)}, so that was a little ${x.off<0?'fast':'slow'}.`:'That is right on target.'}`,x.off<0?'Faster than planned':x.off?'A tough one':'Right on target');
      else if(shortOfPlan)say(`You stopped before the end of the ${name} part. Part of a session still counts.`,'Cut short');
      else say(`You finished the ${name} part.`,'Workout done');
    }else{
      if(shortOfPlan)say(ran.length?`You finished ${ran.length} of ${n} ${what}. Part of a session still counts.`:`You didn't finish any of the ${n} ${what} this time. The running still counts.`,'Cut short');
      if(judged.length&&judged.length===ran.length){
        say(on===judged.length?`${ran.length===1?'It was':on===2?`Both ${what} were`:`All ${on} ${what} were`} on target, ${range(judged[0].z)}.`:`You hit ${on} of ${judged.length} ${what} on target${fast?`, with ${fast} too fast`:''}${slow?`${fast?' and':', with'} ${slow} too slow`:''}. The target was ${range(judged[0].z)}.`,
          on===judged.length?'Right on target':on>=judged.length*.6?`Most ${what} on target`:fast>=slow?'Faster than planned':'A tough one');
      }else if(!shortOfPlan)say(`You finished all ${n} ${what}.`,'Every one done');
      const like=judged.length>2&&judged.every(x=>x.z[0]===judged[0].z[0]),a=judged[0]?.p,b=judged[judged.length-1]?.p;
      if(like&&b>a*1.04)say(`You slowed from ${pace(a)} on the first to ${pace(b)} on the last. Start the first one a little easier next time.`);
      else if(like&&judged.every(x=>Math.abs(x.p/a-1)<.03))say('Your pace barely changed from first to last, which is hard to do.');
      else if(like&&fast>on)say('Hold back next time. The aim is for the last one to match the first.');
    }
  }

  // how much of the plan was covered
  if(w&&!race&&!shortOfPlan){
    const byDist=flat.every(s=>s.dist!=null),byTime=flat.every(s=>s.time!=null),k=byDist?'dist':byTime&&'time';
    if(k){
      const want=flat.reduce((a,s)=>a+s[k],0),got=byDist?r.m:r.s,f=byDist?dist:s=>`${Math.round(s/60)} minutes`;
      if(got<want*.9)say(`You did ${f(got)} of the planned ${f(want)}. A shorter run still counts, so there's no need to make it up.`,'Shorter than planned');
      else if(got>want*1.2)say(`You did ${f(got)}, more than the planned ${f(want)}. Go easy tomorrow, because extra distance adds up.`,'More than planned');
      else if(!(did&&hard.length))say(`You covered the planned ${f(want)}.`,flat.some(s=>s.zone==='walk')?'Every minute done':'');
    }
  }

  // easy days
  const ez=allEasy&&!race&&C.zonePace('easy',vdot,goal);
  if(ez){
    if(avg<ez[0]*.98)say(`You averaged ${pace(avg)}, which is quicker than your easy pace of ${range(ez)}. Slowing down on easy days leaves more for the hard ones.`,'Quick for an easy day');
    else say(`You averaged ${pace(avg)} and kept it easy, which is the point of this run.`,'Nicely controlled');
  }
  if((allEasy||flat.some(s=>s.zone==='walk'))&&!race&&r.feel>=4)say('An easy run that feels hard is often a sign of tiredness. Take the next one gently.');

  // pacing, only for runs meant to be steady
  if(pts?.length>9&&r.m>=3000&&(!w||flat.length===1)){
    const q=quarters(pts),first=(q[0]+q[1])/2,last=(q[2]+q[3])/2,d=last/first-1,hill=hilly?' The hills may be part of that.':'';
    if(d>.06&&q[0]===Math.min(...q))say(`You slowed from ${pace(q[0])} in the first quarter to ${pace(q[3])} in the last, so you probably started too fast.${hill}`,'Quick start, slower finish');
    else if(d>.03)say(`Your second half was slower, ${pace(last)} against ${pace(first)}.${hill}`,'Eased off late');
    else if(d<-.03)say(`Your second half was faster, ${pace(last)} against ${pace(first)}.${hill}`,'Strong finish');
    else if(Math.max(...q)<Math.min(...q)*1.06)say('You held a steady pace from start to finish.','Well paced');
  }

  // against the six weeks before
  const past=runs.filter(x=>x.id!==r.id&&x.start<r.start&&r.start-x.start<WEEKS&&x.m>0&&x.s>0);
  if(past.length>=3){
    if(r.m>Math.max(...past.map(x=>x.m))*1.02)say('This was your longest run in six weeks.','Longest in six weeks');
    else if(!w){
      const p=past.reduce((a,x)=>a+x.s,0)/past.reduce((a,x)=>a+x.m,0)*1000,d=avg/p-1;
      say(`You averaged ${pace(avg)}, ${Math.abs(d)<.02?'about the same as':d<0?'faster than':'slower than'} your ${pace(p)} average over the six weeks before.`,Math.abs(d)<.02?'A steady one':d<0?'Quicker than usual':'An easier one');
    }
  }
  if(!lines.length)say(`You averaged ${pace(avg)}. After a few more runs, this will compare them.`,'Run done');
  return {title:cap(titles[0]||'Run done'),lines:lines.slice(0,4)};
}
