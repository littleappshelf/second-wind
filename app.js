/* Screens. Each route returns markup; clicks and forms are handled at the bottom. */
import * as C from './core.js';
import {S,load,get,del,saveSettings,savePlan,saveRun,removeRun,track,backup,restore} from './store.js';
import {esc,profile,stepLen,stepName,paceRange,routeMap} from './ui.js';
import * as F from './fit.js';
import {review} from './review.js';
import * as Strava from './strava.js';
import * as Garmin from './garmin.js';
import {gps,startGps,stopGps,begin,recover,close,isLive,say,voices} from './live.js';
const $=s=>document.querySelector(s),view=$('#view'),DAY=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const u=()=>S.settings.units,today=()=>C.ymd(),dayOf=r=>C.ymd(new Date(r.start));
const nice=(d,o={weekday:'long',day:'numeric',month:'long'})=>new Date(d+'T12:00').toLocaleDateString(undefined,o);
const workout=id=>S.plan?.workouts.find(w=>w.id===id);
const total=w=>C.totals(w.steps,S.settings.vdot,S.plan?.goal);
const pretty=(m,dp=1)=>`${+(m/C.unit(u())).toFixed(dp)} ${u()}`;
const lengthOf=w=>{const t=total(w);return w.steps.some(s=>s.repeat||s.time)?`about ${pretty(t.m)}, ${Math.round(t.s/60)} min`:pretty(t.m)};
const GEAR='<a class="btn icon" href="#/settings" aria-label="Settings"><svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/></svg></a>';
const head=(t,back)=>`<div class="head">${back?`<a class="btn icon" href="${back}" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></a>`:''}<h1>${t}</h1>${back?'':GEAR}</div>`;
const planName=()=>S.plan.raceName||C.GOALS[S.plan.goal];
const mapLink=q=>(/iPhone|iPad|Mac/.test(navigator.userAgent)?'https://maps.apple.com/?q=':'https://www.google.com/maps/search/?api=1&query=')+encodeURIComponent(q);
const place=()=>S.plan?.place?`<p>${esc(S.plan.place)}. <a href="${esc(mapLink(S.plan.place))}" target="_blank" rel="noopener">Open in Maps</a></p>`:'';
let toastT;const toast=t=>{$('#toast').textContent=t;clearTimeout(toastT);toastT=setTimeout(()=>$('#toast').textContent='',3500)};
const go=h=>{if(location.hash===h)render();else location.hash=h};

/* ---------- today ---------- */
function weekStats(mon){
  const end=C.addDays(mon,6),runs=S.runs.filter(r=>{const d=dayOf(r);return d>=mon&&d<=end});
  return {runs,m:runs.reduce((a,r)=>a+r.m,0),s:runs.reduce((a,r)=>a+r.s,0)};
}
function fitnessNote(){
  const x=S.settings.suggest;if(!x||S.settings.vdot&&x.vdot<=S.settings.vdot)return '';
  return `<div class="note"><b>You're ${S.settings.vdot?'fitter than your plan thinks':'ready for target paces'}</b><p>Your ${esc(x.name)} in ${C.fmtTime(x.s)} points to ${S.settings.vdot?'faster training paces':'these training paces'}.</p><div class="row"><button data-a="fit-yes" class="primary">Update my paces</button><button data-a="fit-no" class="plain">Not now</button></div></div>`;
}
function workoutCard(w,label){
  return `<div class="card hero"><small>${label}</small><h1>${esc(w.title)}</h1><p class="mute">${lengthOf(w)}</p>${profile(w.steps,S.settings.vdot,S.plan.goal)}<p>${esc(w.why)}</p>${w.type==='race'?place():''}
  <div class="row"><a class="btn primary grow" href="#/start/${esc(w.id)}">Start</a><a class="btn" href="#/workout/${esc(w.id)}">Details</a></div></div>`;
}
function vToday(){
  const d=today(),p=S.plan,mon=C.monday(d);
  if(!p)return head('<img class="logo" src="icons/logo.svg" alt="">second wind')+`${fitnessNote()}<div class="card hero"><h1>Train for something</h1>${profile([{time:600,zone:'easy'},{repeat:5,steps:[{time:200,zone:'interval'},{time:120,zone:'easy'}]},{time:600,zone:'easy'}])}
    <p>Pick a goal and the days you can run. You'll get a week-by-week plan with paces to suit you, and a voice to guide each run.</p>
    <a class="btn primary wide" href="#/setup">Build my plan</a></div><a class="btn wide" href="#/start">Just run</a>`;
  const now=p.workouts.filter(w=>w.date===d),w=now.find(w=>!w.done&&!w.skipped)||now[0],next=p.workouts.find(x=>x.date>d&&!x.done&&!x.skipped);
  const week=p.workouts.filter(x=>x.date>=mon&&x.date<=C.addDays(mon,6)),st=weekStats(mon),plan=week.filter(x=>!x.skipped).reduce((a,x)=>a+total(x).m,0);
  const strip=DAY.map((n,i)=>{
    const x=C.addDays(mon,i),o=week.find(k=>k.date===x),ran=st.runs.some(r=>dayOf(r)===x),c=ran||o?.done?'done':o?(o.skipped||x<d?'miss':'has'):'';
    return `<div class="${x===d?'today':''}" aria-label="${n}: ${c==='done'?'run done':c==='has'?'run planned':c==='miss'?'missed':'rest'}">${n}<i class="${c}"></i></div>`}).join('');
  const left=p.raceDate&&C.daysBetween(d,p.raceDate);
  return head(nice(d,{weekday:'long',day:'numeric',month:'short'}))+fitnessNote()+
    (w&&!w.done&&!w.skipped?workoutCard(w,w.type==='race'?'Race day':"Today's run")
    :w?.done?`<div class="card"><h1>${esc(w.title)} done</h1><p>${next?`Next up: ${esc(next.title)} on ${nice(next.date,{weekday:'long'})}.`:'That was the last run in your plan. Congratulations!'}</p>${S.runs.some(r=>r.id===w.done)?`<a class="btn" href="#/activity/${esc(w.done)}">See how it went</a>`:''}</div>`
    :next?`<div class="card"><h1>${w?'Skipped today':'Rest day'}</h1><p>Next up: <a href="#/workout/${esc(next.id)}">${esc(next.title)}</a> on ${nice(next.date,{weekday:'long',day:'numeric',month:'short'})}.</p></div>`
    :`<div class="card"><h1>Plan finished</h1><p>Take a few easy days, then pick the next goal.</p><a class="btn primary" href="#/setup">Build a new plan</a></div>`)+
    `<h2>This week</h2><div class="week">${strip}</div><div class="row" style="justify-content:space-between"><span><b class="num">${pretty(st.m)}</b> of ${pretty(plan,0)}</span></div><div class="bar"><i style="width:${Math.min(100,st.m/(plan||1)*100)}%"></i></div>`+
    (left>0?`<h2>${esc(planName())}</h2><p><b>${left} day${left===1?'':'s'} to go</b>, ${nice(p.raceDate)}.${S.settings.vdot?` On today's fitness you'd finish in about <b class="num">${C.fmtTime(Math.round(C.predict(S.settings.vdot,C.RACES[p.goal])/5)*5)}</b>.`:''}</p>${place()}`:'');
}

/* ---------- plan ---------- */
function planRow(w){
  const run=w.done&&S.runs.find(r=>r.id===w.done),d=new Date(w.date+'T12:00');
  return `<li class="${w.skipped?'off':''}"><a href="#/workout/${esc(w.id)}"><span class="day">${DAY[C.weekday(w.date)]}<b class="num">${d.getDate()}</b></span><span class="t"><b>${esc(w.title)}</b><small>${run?`Ran ${pretty(run.m)}`:w.skipped?'Skipped':lengthOf(w)}</small></span>${w.done?'<span class="tick">Done</span>':profile(w.steps,S.settings.vdot,S.plan.goal,{small:true})}</a></li>`;
}
function vPlan(){
  const p=S.plan;
  if(!p)return head('Plan')+`<p>No plan yet. Choose a goal and the days you can run, and one will be built around them.</p><a class="btn primary" href="#/setup">Build my plan</a>`;
  const mon=C.monday(today());let h='';
  for(let w=0;w<p.weeks;w++){
    const m=C.addDays(p.first,w*7),ws=p.workouts.filter(x=>x.date>=m&&x.date<=C.addDays(m,6));if(!ws.length)continue;
    h+=`<details ${m===mon||m===C.addDays(mon,7)||w===0&&m>mon?'open':''}><summary style="padding:14px 0;cursor:pointer"><b>Week ${w+1}</b> <span class="mute">${nice(m,{day:'numeric',month:'short'})}, ${pretty(ws.reduce((a,x)=>a+total(x).m,0),0)}${m===mon?', this week':''}</span></summary><ul class="list">${ws.map(planRow).join('')}</ul></details>`;
  }
  return head(esc(planName()))+(p.raceDate?`<p class="mute">${p.raceName?esc(C.GOALS[p.goal])+', ':'Race day is '}${nice(p.raceDate)}</p>${place()}<p><a href="#/race">${p.raceName||p.place?'Edit race details':'Add race name and location'}</a></p>`:'')+p.notes.map(n=>`<div class="note warn"><p>${esc(n)}</p></div>`).join('')+h+
    `<p style="margin-top:28px" class="row"><a class="btn" href="#/garmin">Garmin watch</a><a class="btn" href="#/setup">Build a new plan</a><button data-a="plan-del" class="plain danger">Delete plan</button></p>`;
}
const stepRow=s=>`<li><span><b>${esc(stepName(s))}</b> ${stepLen(s,u())}</span><span>${paceRange(s.zone,S.settings.vdot,S.plan?.goal,u())}</span></li>`;
function vWorkout(id){
  const w=workout(id);if(!w)return vPlan();
  const mon=C.monday(w.date),opts=DAY.map((n,i)=>C.addDays(mon,i)).filter(d=>d===w.date||d>=today()&&(!S.plan.raceDate||d<S.plan.raceDate));
  return head(esc(w.title),'#/plan')+`<p class="mute">${nice(w.date)}, ${lengthOf(w)}</p>${profile(w.steps,S.settings.vdot,S.plan.goal)}<p>${esc(w.why)}</p>${w.type==='race'?place():''}
  <ul class="steps">${w.steps.map(s=>s.repeat?`<li class="rep"><b>Repeat ${s.repeat} times</b><ul>${s.steps.map(stepRow).join('')}</ul></li>`:stepRow(s)).join('')}</ul>
  ${w.done?(S.runs.some(r=>r.id===w.done)?`<a class="btn primary wide" href="#/activity/${esc(w.done)}">See how it went</a>`:'<p class="tick">Done</p>'):`<a class="btn primary wide" href="#/start/${esc(id)}">Start</a>
  ${w.type!=='race'&&opts.length>1?`<label><span>Move to another day</span><select data-c="move" data-id="${esc(id)}">${opts.map(d=>{const o=S.plan.workouts.find(x=>x.date===d&&x!==w);return `<option value="${d}" ${d===w.date?'selected':''}>${nice(d,{weekday:'long',day:'numeric',month:'short'})}${o&&!o.done?` (swap with ${esc(o.title)})`:''}</option>`}).join('')}</select></label>`:''}
  <button data-a="watch" data-id="${esc(id)}" class="wide" style="margin-top:10px">Send to Garmin watch</button>
  <div class="row" style="margin-top:10px"><a class="btn" href="#/log/${esc(id)}">Already ran it</a><button data-a="skip" data-id="${esc(id)}" class="plain">${w.skipped?'Put it back':'Skip this run'}</button></div>`}`;
}

/* ---------- plan setup ---------- */
const radio=(n,v,l,on)=>`<label><input type="radio" name="${n}" value="${v}" ${on?'checked':''}><span>${l}</span></label>`;
const RACE_OPTS=[['5000','5K'],['10000','10K'],['21097.5','Half marathon'],['42195','Marathon'],['1609.344','1 mile'],['3000','3K']].map(([v,l])=>`<option value="${v}">${l}</option>`).join('');
const raceFields=(p={})=>`<label><span>Race name (optional)</span><input name="raceName" maxlength="60" autocomplete="off" placeholder="e.g. Sydney Half Marathon" value="${esc(p.raceName)}"></label><label><span>Location (optional)</span><input name="place" maxlength="120" autocomplete="off" placeholder="e.g. the start line or suburb" value="${esc(p.place)}"></label>`;
const vRace=()=>S.plan?.raceDate?head('Race details','#/plan')+`<form data-f="race">${raceFields(S.plan)}<button class="primary wide">Save</button></form>`:vPlan();
function vSetup(){
  const lastWeek=weekStats(C.addDays(C.monday(today()),-7)).m/C.unit(u()),days=[1,3,5,6];
  return head('Build a plan','#/today')+`<form data-f="setup">
  <fieldset><legend>What are you training for?</legend><div class="choices">${Object.entries(C.GOALS).map(([k,l],i)=>radio('goal',k,l,i===1)).join('')}</div></fieldset>
  <fieldset data-for="recover"><legend>What are you coming back from?</legend><div class="choices">${Object.entries(C.COMEBACK).map(([k,x],i)=>radio('reason',k,x.name,!i)).join('')}</div></fieldset>
  <p class="note warn" data-for="injury">Get the all-clear from your doctor or physio before you start, and stop if the pain comes back.</p>
  <fieldset data-for="recover"><legend>How many weeks?</legend><div class="choices">${[2,3,4,6,8].map(n=>radio('weeks',n,n,n===4)).join('')}</div><small>All easy running, building back towards your normal week. Pick longer after a marathon, a long break or an injury.</small></fieldset>
  <div data-for="race">${raceFields()}</div>
  <label data-for="race"><span>Race day</span><input type="date" name="raceDate" min="${C.addDays(today(),21)}" max="${C.addDays(today(),182)}" value="${C.addDays(C.monday(today()),55)}"><small>Or pick any day you'd like to be ready for.</small></label>
  <label data-for="notfirst"><span id="kmq">How far do you run in a normal week? (${u()})</span><input type="number" name="km" inputmode="decimal" min="0" max="200" step="any" value="${Math.round(lastWeek)||15}" required></label>
  <fieldset data-for="train"><legend>A recent race or hard effort</legend><div class="pair"><select name="rdist" aria-label="Distance"><option value="">Not sure</option>${RACE_OPTS}</select><input name="rtime" aria-label="Finish time" placeholder="Time, e.g. 27:30" autocomplete="off"></div><small>This sets your training paces. ${S.settings.vdot?'Leave it as "Not sure" to keep your current paces.':'Without one, runs are guided by effort until you log a fast run.'}</small></fieldset>
  <fieldset><legend>Which days can you run?</legend><div class="choices days">${DAY.map((d,i)=>`<label><input type="checkbox" name="days" value="${i}" ${days.includes(i)?'checked':''}><span>${d}</span></label>`).join('')}</div></fieldset>
  <fieldset data-for="train"><legend>Long run day</legend><div class="choices days">${DAY.map((d,i)=>radio('longDay',i,d,i===6)).join('')}</div></fieldset>
  <fieldset><legend>Start</legend><div class="choices">${radio('start','today','Today',true)}${radio('start','monday','Next Monday')}</div></fieldset>
  <p><small>If you have an injury or a health condition, or you're new to exercise, check with your doctor before starting.</small></p>
  <p class="danger" id="err" role="alert"></p><button class="primary wide">Build my plan</button></form>`;
}
function setupFields(){
  const f=$('form[data-f=setup]');if(!f)return;const g=f.goal.value;
  const rec=g==='recover',show={race:!!C.RACES[g],notfirst:g!=='first5k',train:g!=='first5k'&&!rec,recover:rec,injury:rec&&f.reason.value==='injury'};
  f.querySelectorAll('[data-for]').forEach(e=>e.hidden=!show[e.dataset.for]);
  $('#kmq').textContent=rec?`How far did you run in a normal week before? (${u()})`:`How far do you run in a normal week? (${u()})`;
}
async function onSetup(f){
  const goal=f.goal.value,err=t=>$('#err').textContent=t,d=today(),days=[...f.querySelectorAll('[name=days]:checked')].map(x=>+x.value);
  const start=f.start.value==='monday'?C.addDays(C.monday(d),7):d,first=goal==='first5k',rec=goal==='recover',longDay=+f.longDay.value,raceDate=C.RACES[goal]?f.raceDate.value:null;
  if(first?days.length<3:days.length<2)return err(`Choose at least ${first?'three':'two'} days.`);
  if(!first&&!rec&&!days.includes(longDay))return err('Your long run day has to be one of the days you can run.');
  if(raceDate!==null&&!raceDate)return err('Choose a race day.');
  if(raceDate&&C.daysBetween(start,raceDate)<21)return err('A plan needs at least three weeks before race day.');
  if(raceDate&&C.daysBetween(start,raceDate)>182)return err('Plans run for up to 26 weeks. Choose General fitness for now, and build your race plan closer to the day.');
  let vdot=S.settings.vdot;
  if(!first&&!rec&&f.rdist.value){
    vdot=readFitness(f.rdist.value,f.rtime.value);
    if(!vdot)return err('Check the time for your recent race. Use minutes and seconds, like 27:30, or 1:52:00 for longer races.');
  }
  if(S.plan&&!confirm('Replace your current plan? Your past runs are kept.'))return;
  S.settings.vdot=vdot;delete S.settings.suggest;
  const raceName=raceDate?f.raceName.value.trim():'';
  S.plan=C.makePlan({goal,start,raceDate,raceName,reason:f.reason.value,weeks:rec?+f.weeks.value:undefined,km:first?0:+f.km.value*C.unit(u())/1000,days,longDay,vdot,units:u()});
  if(raceDate)Object.assign(S.plan,{raceName,place:f.place.value.trim()});
  await savePlan();await saveSettings();navigator.storage?.persist?.();go('#/plan');scrollTo(0,0);
}
function readFitness(dist,time){
  const s=C.parseTime(time);if(!s)return null;
  const v=C.vdotFromRace(+dist,s);return v>=12&&v<=85?v:null;
}

/* ---------- start a run ---------- */
let indoor=false;
function vStart(id){
  const w=id?workout(id):null,t=S.plan?.workouts.find(x=>x.date===today()&&!x.done&&!x.skipped);
  return head(w?esc(w.title):'Free run',w?`#/workout/${esc(id)}`:null)+(w?`<p class="mute">${lengthOf(w)}</p>${profile(w.steps,S.settings.vdot,S.plan.goal)}`
    :`<p>Run as far as you like. You'll hear your pace every ${u()==='mi'?'mile':'kilometre'}.</p>${t?`<p><a href="#/start/${esc(t.id)}">Do today's ${esc(t.title)} instead</a></p>`:''}`)+
  `<label class="switch"><span>Indoor run<small>No GPS. Enter the distance at the end.</small></span><input type="checkbox" role="switch" data-c="indoor" ${indoor?'checked':''}></label>
  <label class="switch"><span>Voice coach</span><input type="checkbox" role="switch" data-c="voice" ${S.settings.voice?'checked':''}></label>
  <p id="gps" class="note" role="status"></p>
  <button data-a="start" data-id="${esc(id||'')}" class="primary wide" style="min-height:72px;font-size:1.4rem">Start</button>
  <p><small>Keep the app open while you run. A web app can't follow GPS once the phone is locked, so the screen stays on and there's a pocket lock on the next screen.</small></p>
  <a class="btn plain" href="#/log">Add a past run by hand</a>`;
}
function gpsNote(){
  const e=$('#gps');if(!e)return;e.hidden=indoor;const g=gps.last,ok=g&&Date.now()-g.t<10000;
  e.classList.toggle('warn',gps.error==='denied'||gps.error==='missing');
  e.textContent=gps.error==='denied'?'Location is blocked. Allow it for this site in your phone settings, or switch on Indoor run.':gps.error==='missing'?"This device can't share its location. Switch on Indoor run to time your run."
    :ok?(g.acc<=20?`GPS ready, accurate to ${Math.round(g.acc)} m`:`GPS is weak (${Math.round(g.acc)} m). Wait a moment in the open for a better signal.`):'Finding GPS…';
}

/* ---------- save or edit a run ---------- */
let pending=null; // finished run waiting to be saved
const FEEL=['Very easy','Easy','Moderate','Hard','All out'];
const guessTitle=t=>{const h=new Date(t).getHours();return h<12?'Morning run':h<17?'Afternoon run':'Evening run'};
const local=t=>{const d=new Date(t);return `${C.ymd(d)}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`};
function runForm(r,mode){ // mode: live, edit, log
  const gpsRun=mode==='live'?!r.indoor:['gps','import','strava'].includes(r.source);
  const day=S.plan&&mode!=='edit'&&!r.workoutId&&S.plan.workouts.find(w=>w.date===C.ymd(new Date(r.start))&&!w.done);
  return `<form data-f="run" data-mode="${mode}" data-id="${esc(r.id||'')}">
  ${mode==='log'?`<label><span>When</span><input type="datetime-local" name="when" value="${local(r.start)}" max="${local(Date.now()+6e4)}" required></label>`:''}
  ${gpsRun?'':`<label><span>Distance (${u()})</span><input name="dist" type="number" inputmode="decimal" step="any" min="0.01" max="500" value="${r.m?+(r.m/C.unit(u())).toFixed(2):''}" required></label>`}
  ${mode==='live'||gpsRun?'':`<label><span>Time</span><input name="time" placeholder="e.g. 32:10" value="${r.s?C.fmtTime(r.s):''}" autocomplete="off" required></label>`}
  <label><span>Name</span><input name="title" maxlength="80" value="${esc(r.title||guessTitle(r.start))}"></label>
  ${day?`<label class="switch"><span>Count this as ${esc(day.title)}</span><input type="checkbox" role="switch" name="link" value="${esc(day.id)}" checked></label>`:''}
  <fieldset><legend>How did it feel?</legend><div class="choices">${FEEL.map((l,i)=>radio('feel',i+1,l,r.feel===i+1)).join('')}</div></fieldset>
  <label><span>Notes</span><textarea name="notes" maxlength="2000">${esc(r.notes)}</textarea></label>
  <p class="danger" id="err" role="alert"></p><button class="primary wide">Save run</button>
  ${mode==='live'?'<p class="row"><button type="button" data-a="back-live" class="grow">Keep running</button><button type="button" data-a="discard" class="plain danger">Discard run</button></p>':''}</form>`;
}
const stats=r=>`<div class="stats"><div><b>${C.fmtDist(r.m,u())}</b><span>${u()}</span></div><div><b>${C.fmtTime(r.s)}</b><span>time</span></div><div><b>${C.fmtPace(r.m?r.s/r.m*1000:0,u())}</b><span>pace /${u()}</span></div></div>`;
function vSave(){
  if(!pending)return vToday();
  return head('Nice work','').replace(GEAR,'')+(pending.indoor?`<p>You ran for <b class="num">${C.fmtTime(pending.s)}</b>.</p>`:stats(pending)+routeMap(pending.pts,S.settings.map))+
    (pending.gaps?`<div class="note warn"><p>GPS dropped out ${pending.gaps===1?'once':`${pending.gaps} times`}. Those stretches are measured in a straight line, so the distance may read short.</p></div>`:'')+runForm(pending,'live');
}
const vLog=id=>{const w=id&&workout(id);return head('Add a run',w?`#/workout/${esc(id)}`:'#/activity')+runForm({start:w&&w.date<today()?new Date(w.date+'T07:00').getTime():Date.now()-36e5,title:w?.title,workoutId:w?.id,m:0,s:0},'log').replace('<form',`<form data-workout="${esc(id||'')}"`)};
async function onRun(f){
  const mode=f.dataset.mode,err=t=>$('#err').textContent=t,old=mode==='edit'?S.runs.find(r=>r.id===f.dataset.id):null;
  const p=mode==='live'?pending:null,r=old?{...old}:{source:p?(p.indoor?'indoor':'gps'):'manual'};
  if(p){if(p.marks)r.marks=p.marks;r.start=p.start;r.m=p.m;r.s=p.s;r.elapsed=(p.end-p.start)/1000}
  if(mode==='log'){r.start=new Date(f.when.value).getTime();if(!r.start)return err('Choose when you ran.')}
  if(f.dist)r.m=+f.dist.value*C.unit(u());
  if(f.time){r.s=C.parseTime(f.time.value);if(!r.s)return err('Enter the time as minutes and seconds, like 32:10.')}
  if(!(r.m>0&&r.s>0))return err('This run has no distance, so there is nothing to save. Keep running or discard it.');
  r.title=f.title.value.trim()||guessTitle(r.start);r.notes=f.notes.value.trim();r.feel=+f.feel.value||null;
  if(!old){r.id=String(r.start);while(S.runs.some(x=>x.id===r.id))r.id=String(+r.id+1)}
  if(p?.pts.length>1){r.efforts=C.efforts(p.pts);r.climb=C.climb(p.pts)}
  await saveRun(r,p&&!p.indoor?p.pts:null);
  if(r.source==='strava')await Strava.setOwn(r.id,{feel:r.feel,notes:r.notes,...(r.title!==old.title?{title:r.title}:{})});
  const w=workout(p?.workoutId||f.dataset.workout||(f.link?.checked?f.link.value:''));
  if(w&&!w.done){w.done=r.id;w.skipped=false;await savePlan()}
  await suggest(r,w);
  if(p){pending=null;await close()}
  toast('Run saved');go(`#/activity/${r.id}`);
}
/** Offer faster paces when a run shows them. Only hard efforts count when there is nothing to compare with. */
async function suggest(r,w){
  let best=null;const all=r.efforts?Object.entries(r.efforts).map(([n,s])=>[n,C.EFFORTS.find(e=>e[0]===n)[1],s]):[[pretty(r.m),r.m,r.s]];
  for(const [name,m,s] of all){if(m<3000)continue;const v=C.vdotFromRace(m,s);if(v<85&&(!best||v>best.vdot))best={name,s,vdot:v}}
  if((r.source==='import'||r.source==='strava')&&!r.efforts&&r.indoor||Date.now()-r.start>42*864e5||S.settings.suggest?.vdot>=best?.vdot)return;
  if(best&&(S.settings.vdot?best.vdot>S.settings.vdot+.5:r.feel>=4||w?.type==='race')){S.settings.suggest=best;await saveSettings()}
}

/* ---------- activity ---------- */
let barAt=11,showAll=false;
const TOPS=()=>C.EFFORTS.map(([n])=>{let b=null;for(const r of S.runs){const s=r.efforts?.[n];if(s&&(!b||s<b.s))b={n,s,r}}return b}).filter(Boolean);
const distanceForm=(id,skip='')=>`<form data-f="distance" data-id="${esc(id)}" class="row" style="margin-top:10px"><input name="d" inputmode="decimal" aria-label="Distance in ${u()}" placeholder="Distance (${u()})" autocomplete="off" required style="flex:1;min-width:0;width:auto"><button>Add</button>${skip}</form>`;
const when=t=>`${nice(C.ymd(new Date(t)),{weekday:'short',day:'numeric',month:'short'})}, ${new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}`;
/** Watch runs that arrived without a distance, which happens on treadmills. */
const noDistance=()=>Garmin.waiting().map(([id,x])=>`<div class="card"><b>How far did you run?</b><p>Your watch recorded ${C.fmtTime(x.s)} on ${when(x.start)}, but no distance.</p>${distanceForm(id,`<button type="button" data-a="garmin-skip" data-id="${esc(id)}" class="plain">Skip</button>`)}</div>`).join('');
function vActivity(){
  if(!S.runs.length)return head('Activity')+noDistance()+`<p>Your runs will show up here with splits, a map and your best times.</p><p class="row"><a class="btn primary" href="#/start">Go for a run</a><a class="btn" href="#/log">Add a past run</a></p><p><small>Coming from another app? Import your files from Settings.</small></p>`;
  const mon=C.monday(today()),weeks=Array.from({length:12},(_,i)=>weekStats(C.addDays(mon,(i-11)*7))),max=Math.max(...weeks.map(w=>w.m),1),w=weeks[barAt],yr=S.runs.filter(r=>dayOf(r).slice(0,4)===today().slice(0,4));
  const tops=TOPS(),list=showAll?S.runs:S.runs.slice(0,20);
  return head('Activity')+noDistance()+`<div><b class="num" style="font-size:2.2rem;line-height:1">${pretty(w.m)}</b><p class="mute" style="margin-top:4px">${barAt===11?'This week':'Week of '+nice(C.addDays(mon,(barAt-11)*7),{day:'numeric',month:'long'})}, ${w.runs.length} run${w.runs.length===1?'':'s'}, ${C.fmtTime(w.s)}</p></div>
  <div class="bars" role="group" aria-label="Distance by week">${weeks.map((x,i)=>`<button data-a="bar" data-i="${i}" aria-pressed="${i===barAt}" aria-label="Week of ${nice(C.addDays(mon,(i-11)*7),{day:'numeric',month:'long'})}: ${pretty(x.m)}"><i style="height:${x.m/max*100}%"></i></button>`).join('')}</div>
  <div class="axis"><span>${nice(C.addDays(mon,-77),{day:'numeric',month:'short'})}</span><span>This week</span></div>
  <p>This year: <b class="num">${pretty(yr.reduce((a,r)=>a+r.m,0),0)}</b> over ${yr.length} run${yr.length===1?'':'s'}</p>
  ${tops.length?`<h2>Best times</h2><table><tbody>${tops.map(t=>`<tr><td><b>${t.n}</b></td><td class="num">${C.fmtTime(t.s)}</td><td><a href="#/activity/${esc(t.r.id)}">${nice(dayOf(t.r),{day:'numeric',month:'short',year:'numeric'})}</a></td></tr>`).join('')}</tbody></table>`:''}
  ${tops.length&&S.runs.some(r=>r.source==='strava')?'<p><small>Best times leave out runs synced from Strava.</small></p>':''}
  <h2>Runs</h2><ul class="list">${list.map(r=>`<li><a href="#/activity/${esc(r.id)}"><span class="t"><b>${esc(r.title)}</b><small>${nice(dayOf(r),{weekday:'short',day:'numeric',month:'short'})}, ${C.fmtTime(r.s)}, ${C.fmtPace(r.s/r.m*1000,u())} /${u()}</small></span><b class="num" style="font-size:1.35rem">${pretty(r.m,2)}</b></a></li>`).join('')}</ul>
  ${S.runs.length>list.length?'<button data-a="all" class="plain">Show all runs</button>':''}${Garmin.connected()?'<p><small>Pull down from the top to check Garmin for new runs.</small></p>':''}<p><a class="btn" href="#/log">Add a past run</a></p>`;
}
const tried=new Set(); // Strava runs whose route was asked for since the app opened
const reviewCard=(r,pts,w)=>{const x=review({run:r,pts,w,goal:S.plan?.goal,vdot:S.settings.vdot,u:u(),runs:S.runs});return `<div class="card review"><h2>${esc(x.title)}</h2>${x.lines.map(t=>`<p>${esc(t)}</p>`).join('')}</div>`};
async function vRun(id){
  const r=S.runs.find(x=>x.id===id);if(!r)return vActivity();
  const st=r.source==='strava',pts=await track(id),loading=st&&!pts&&!tried.has(id);
  if(loading){tried.add(id);Strava.loadTrack(r).catch(e=>toast(e.message)).then(()=>{if(location.hash===`#/activity/${id}`)render()})}
  const sp=pts?C.splits(pts,C.unit(u())):[],pc=s=>s.time/s.dist*1000,fast=Math.min(...sp.map(pc)),w=S.plan?.workouts.find(w=>w.done===id);
  const tops=TOPS().filter(t=>t.r.id===id),beats=sp.some(s=>s.hr),routed=pts?.some(p=>p[1]!=null);
  return head(esc(r.title),'#/activity')+`<p class="mute">${nice(dayOf(r))} at ${new Date(r.start).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}${r.source==='indoor'||r.indoor?', indoors':''}${w&&w.title!==r.title?`, counted as ${esc(w.title)}`:''}</p>${stats(r)}${loading?'':reviewCard(r,pts,w)}
  ${tops.length?`<p><b>Your best ${tops.map(t=>t.n).join(', ')}</b></p>`:''}${routeMap(pts,S.settings.map)}${loading?'<p class="mute">Getting the route from Strava…</p>':''}
  ${r.climb!=null||r.feel||r.hr?`<p>${[r.hr&&`Heart rate averaged ${r.hr}${r.maxHr?` and peaked at ${r.maxHr}`:''}`,r.climb!=null&&`Climbed about ${u()==='mi'?Math.round(r.climb*3.281)+' ft':r.climb+' m'}`,r.feel&&`Felt ${FEEL[r.feel-1]?.toLowerCase()}`].filter(Boolean).join('. ')}.</p>`:''}
  ${r.notes?`<p style="white-space:pre-wrap">${esc(r.notes)}</p>`:''}
  ${sp.length?`<h2>Splits</h2><table><thead><tr><th>${u()}</th><th style="width:${beats?45:60}%"></th>${beats?'<th>Heart rate</th>':''}<th>Pace</th></tr></thead><tbody>${sp.map((s,i)=>`<tr><td>${s.part?(s.dist/C.unit(u())).toFixed(2):i+1}</td><td><div class="bar"><i style="width:${Math.max(4,fast/pc(s)*100)}%"></i></div></td>${beats?`<td>${s.hr||'–'}</td>`:''}<td>${C.fmtPace(pc(s),u())}</td></tr>`).join('')}</tbody></table>`:''}
  <p class="row" style="margin-top:28px"><a class="btn" href="#/edit/${esc(id)}">Edit</a>${w?`<button data-a="unlink" data-id="${esc(id)}">Not my planned run</button>`:''}${routed&&!st?`<button data-a="gpx" data-id="${esc(id)}">Share GPX</button>`:''}<button data-a="run-del" data-id="${esc(id)}" class="plain danger">${st?'Hide':'Delete'}</button></p>
  ${st?`<p><a href="https://www.strava.com/activities/${esc(id)}" target="_blank" rel="noopener">View on Strava</a></p><p><small>Data from Strava${r.device?`, recorded on ${esc(r.device)}`:', which may include data from Garmin devices'}.</small></p>`:''}
  ${routed&&!st?'<p><small>To put this run on Strava, share the GPX file and upload it at strava.com/upload.</small></p>':''}`;
}

/* ---------- settings ---------- */
function vSettings(){
  const s=S.settings,sw=(k,l,d='')=>`<label class="switch"><span>${l}${d&&`<small>${d}</small>`}</span><input type="checkbox" role="switch" data-c="${k}" ${s[k]?'checked':''}></label>`;
  return head('Settings','#/today')+`<fieldset><legend>Units</legend><div class="choices">${radio('units','km','Kilometres',s.units==='km')}${radio('units','mi','Miles',s.units==='mi')}</div></fieldset>
  ${sw('voice','Voice coach')}
  <label style="margin-top:0"><span>Voice</span><select data-c="voiceId" id="voices"></select></label>
  <fieldset><legend>Speaking speed</legend><div class="choices">${[[.85,'Slower'],[1,'Normal'],[1.15,'Faster']].map(([v,l])=>radio('rate',v,l,(s.rate||1)===v)).join('')}</div></fieldset>
  <button data-a="voice-test" style="margin-bottom:18px">Test the voice</button>
  ${sw('autopause','Auto-pause','Stops the clock when you stop on easy and free runs')}${sw('map','Street map behind routes','Loads map images from OpenStreetMap, which shows them the area you ran in')}
  <h2>Training paces</h2>${s.vdot?`<table><tbody>${['easy','marathon','half','tempo','interval'].map(z=>`<tr><td><b>${C.ZONES[z].name}</b></td><td>${paceRange(z,s.vdot,null,u())}</td></tr>`).join('')}</tbody></table>`:'<p>Enter a recent race or hard effort to get target paces.</p>'}
  <form data-f="fitness"><fieldset><legend>Update from a race</legend><div class="pair"><select name="rdist" aria-label="Distance">${RACE_OPTS}</select><input name="rtime" aria-label="Finish time" placeholder="Time, e.g. 27:30" autocomplete="off" required></div></fieldset><p class="danger" id="err" role="alert"></p><button>Update paces</button></form>
  <h2>Your data</h2><p>Runs are stored only on this device. Save a backup now and then, because clearing your browser data deletes them.</p>
  <p class="row"><button data-a="backup">Save a backup</button><label class="btn" style="margin:0">Restore backup<input type="file" data-c="restore" accept=".json,application/json"></label></p>
  <p class="row"><label class="btn" style="margin:0">Import runs<input type="file" data-c="gpx" multiple></label><a class="btn" href="#/sync">Garmin sync</a><a class="btn" href="#/strava">Strava</a></p><p><small>Import takes FIT, GPX, TCX and Garmin's zip files.</small></p>`;
}
/** Phones hand over their list of voices a moment after the page opens, so this runs again when it arrives. */
function fillVoices(){
  const e=$('#voices');if(!e)return;const list=voices(),me=S.settings.voiceId,place=l=>{try{return new Intl.DisplayNames(undefined,{type:'region'}).of(l.replace('_','-').split('-')[1])}catch{return l}};
  e.innerHTML=`<option value="">Phone's default voice</option>${list.map(v=>`<option value="${esc(v.voiceURI)}" ${v.voiceURI===me?'selected':''}>${esc(v.name)} (${esc(place(v.lang))})</option>`).join('')}`;
}
window.speechSynthesis?.addEventListener?.('voiceschanged',fillVoices);
async function share(name,type,text){
  const f=new File([text],name,{type});
  if(navigator.maxTouchPoints&&navigator.canShare?.({files:[f]})){try{return await navigator.share({files:[f]})}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4);
}
const planned=r=>S.plan?.workouts.find(w=>w.date===dayOf(r)&&!w.done&&r.m>=total(w).m*.4);
/** Saves a run from elsewhere and ticks off that day's workout. False when the run is already here. */
async function addImported({pts,title,...r}){
  const same=S.runs.find(x=>Math.abs(x.start-r.start)<18e4);
  if(same&&same.source!=='strava')return false;
  if(same)await removeRun(same.id); // a file can be kept for good, a synced run can't
  const w=planned(r);
  const run={...r,id:String(Math.round(r.start)),title:(title||w?.title||guessTitle(r.start)).slice(0,80),notes:same?.notes||'',feel:same?.feel||null,source:'import'};
  if(pts&&!r.indoor)run.efforts=C.efforts(pts);
  await saveRun(run,pts);
  if(w){w.done=run.id;w.skipped=false;await savePlan()}
  await suggest(run,w);
  return w||true;
}
function readGpx(text){
  const x=new DOMParser().parseFromString(text,'application/xml'),num=(e,t)=>{const v=e.getElementsByTagNameNS('*',t)[0]?.textContent;return v==null?null:t==='time'?Date.parse(v):+v};
  const k=C.fromFixes([...x.getElementsByTagName('trkpt')].map(e=>({t:num(e,'time')??NaN,lat:+e.getAttribute('lat'),lon:+e.getAttribute('lon'),alt:num(e,'ele'),hr:num(e,'hr')})));
  if(!k)return null;
  const hr=k.pts.map(p=>p[7]).filter(Boolean);
  return {start:k.start,m:k.dist,s:k.moving,title:x.querySelector('trk>name')?.textContent,climb:C.climb(k.pts),pts:k.pts,
    ...(hr.length?{hr:Math.round(hr.reduce((a,b)=>a+b,0)/hr.length),maxHr:hr.reduce((a,b)=>Math.max(a,b))}:{})};
}
/** TCX, which Garmin hands over for runs that came from some other apps and watches. */
function readTcx(text){
  const x=new DOMParser().parseFromString(text,'application/xml'),all=(e,t)=>[...e.getElementsByTagNameNS('*',t)],one=(e,t)=>all(e,t)[0]?.textContent,num=(e,t)=>{const v=one(e,t);return v==null?null:+v};
  const pts=all(x,'Trackpoint').map(e=>({t:Date.parse(one(e,'Time')),lat:num(e,'LatitudeDegrees')??NaN,lon:num(e,'LongitudeDegrees')??NaN,alt:num(e,'AltitudeMeters'),hr:num(all(e,'HeartRateBpm')[0]||e,'Value')})),k=C.fromFixes(pts);
  const laps=all(x,'Lap'),own=(l,t)=>+[...l.children].find(c=>c.localName===t)?.textContent||0,beats=pts.map(p=>p.hr).filter(Boolean);
  const start=Date.parse(laps[0]?.getAttribute('StartTime')),m=laps.reduce((a,l)=>a+own(l,'DistanceMeters'),0)||k?.dist,s=laps.reduce((a,l)=>a+own(l,'TotalTimeSeconds'),0)||k?.moving;
  if(!(m>0&&s>0&&(start>0||k)))return null;
  return {start:k?.start??start,m,s,indoor:!k,climb:k?C.climb(k.pts):null,pts:k?.pts||null,...(beats.length?{hr:Math.round(beats.reduce((a,b)=>a+b,0)/beats.length),maxHr:beats.reduce((a,b)=>Math.max(a,b))}:{})};
}
/** A run from the bytes of a FIT, GPX or TCX file, or null. */
function readRun(bytes,opt){
  if(String.fromCharCode(...bytes.slice(8,12))==='.FIT')return F.runFromFit(bytes,opt);
  const text=new TextDecoder().decode(bytes),r=/<TrainingCenterDatabase/.test(text)?readTcx(text):readGpx(text);
  if(!r)opt?.why?.(/<(trkpt|Trackpoint|Lap)\b/.test(text)?'still':'empty');
  return r;
}
const FILES={read:readRun,add:r=>addImported(r)};
async function importFiles(files){
  let n=0,dup=0,bad=0,ticked=0;
  const one=async bytes=>{
    if(bytes[0]===0x50&&bytes[1]===0x4b){const inside=await F.unzip(bytes);if(!inside.length)bad++;for(const [,b] of inside)await one(b);return}
    try{
      const r=readRun(bytes);
      if(!r){bad++;return}
      const done=await addImported(r);if(!done)dup++;else{n++;if(done!==true)ticked++}
    }catch(e){console.warn(e);bad++}
  };
  for(const f of files)try{await one(new Uint8Array(await f.arrayBuffer()))}catch(e){console.warn(e);bad++}
  toast([`${n} run${n===1?'':'s'} imported`,ticked&&`${ticked} planned run${ticked===1?'':'s'} ticked off`,dup&&`${dup} already here`,bad&&`${bad} had no run in ${bad===1?'it':'them'}`].filter(Boolean).join(', '));
}

/* ---------- Strava ---------- */
async function syncStrava(){
  const fresh=await Strava.sync(async r=>{const w=planned(r);if(w){w.done=r.id;w.skipped=false;await savePlan()}});
  for(const r of fresh)await suggest(r);
  return fresh.length;
}
const quiet=()=>!isLive()&&!pending&&/^#\/(today|plan|activity)?$/.test(location.hash||'#/');
async function autoSync(){
  if(isLive()||pending)return;
  const due=(x,wait)=>x.connected()&&Date.now()-(x.T.synced||0)>=wait;
  if(due(Garmin,12e4)){
    let n=0;
    try{n=await Garmin.sync(FILES)}
    catch(e){n=e.added||0;if(e instanceof Garmin.GarminError){if(e.code&&e.code!=='busy'&&!isLive())toast(e.message)}else console.error(e)}
    if(Garmin.waiting().length&&!n&&quiet())render();
    if(n){if(quiet())render();if(!isLive())toast(`${n} new run${n===1?'':'s'} from Garmin`)}
  }
  if(!due(Strava,6e5)||isLive()||pending)return;
  try{await syncStrava();if(quiet())render()}
  catch(e){if(e instanceof Strava.StravaError){if(e.status)toast(e.message)}else console.error(e)}
}
function vStrava(){
  const T=Strava.T,h=head('Strava','#/settings');
  if(Strava.connected())return h+`<p>Connected. Your runs sync each time you open the app, and tick off the workout planned for that day.</p><p class="mute">${T.synced?`Last synced ${new Date(T.synced).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}`:'Not synced yet'}</p>
    <button data-a="strava-sync" class="primary wide">Sync now</button>
    <div class="note"><p>Strava lets apps keep its data for seven days at most. If you don't open this app for a week, those runs disappear and come back at the next sync. It shows the last six months.</p><p>To keep a run here for good, <a href="#/garmin">import its Garmin file</a>.</p></div>
    <button data-a="strava-off" class="plain danger">Disconnect and delete Strava data</button>`;
  return h+`<p>See your Strava runs here and tick off your plan automatically. If Garmin Connect already sends runs to Strava, your watch runs will come through too.</p>
  <div class="note"><p>You need a paid Strava subscription. Strava requires one to use its API, even for a personal app like this.</p></div>
  <h2>Set it up once</h2><ol style="padding-left:1.3em"><li>Open <a href="https://www.strava.com/settings/api" target="_blank" rel="noopener">strava.com/settings/api</a> and create an app. Any name will do.</li><li>For <b>Authorization Callback Domain</b>, enter <b>${esc(location.hostname)}</b></li><li>Copy the Client ID and Client Secret into the boxes below.</li></ol>
  <form data-f="strava"><label><span>Client ID</span><input name="cid" inputmode="numeric" pattern="[0-9]+" autocomplete="off" value="${esc(T.id)}" required></label>
  <label><span>Client Secret</span><input name="secret" type="password" autocomplete="off" value="${esc(T.secret)}" required></label>
  <p><small>These stay on this device and are only sent to Strava. They aren't included in backups.</small></p>
  <p class="danger" id="err" role="alert"></p><button class="primary wide">Connect to Strava</button></form>
  ${T.state?'<form data-f="code"><h2>Finish connecting</h2><label><span>Code from Strava</span><input name="code" autocomplete="off" required></label><button>Finish</button><p><small>Only needed if Strava sent you back to a page showing a code.</small></p></form>':''}`;
}
/** Strava sends people back here with a code in the address. */
async function fromStrava(){
  const q=new URLSearchParams(location.search);if(!q.has('state'))return;
  const code=q.get('code'),state=q.get('state');
  history.replaceState(null,'',Strava.redirect()+'#/strava');
  if(q.has('error')||!code)return toast('Strava was not connected.');
  if(!Strava.ours(state)){
    view.innerHTML=`<h1>Nearly there</h1><p>Copy this code, then open second wind from your home screen and paste it under Settings, Strava.</p><label><span>Code</span><input id="code" readonly value="${esc(`${code}.${state}`)}"></label><button data-a="copy" class="primary wide">Copy code</button>`;
    document.body.classList.add('modal');return true;
  }
  if(!/activity:read/.test(q.get('scope')||''))return toast('Strava needs permission to view your activities. Connect again and leave that box ticked.');
  await connect(code,state);
}
async function connect(code,state){
  try{await Strava.finish(code,state);toast('Connected. Syncing…');const n=await syncStrava();toast(`${n} run${n===1?'':'s'} synced from Strava`)}
  catch(e){if(!(e instanceof Strava.StravaError))console.error(e);toast(e.message)}
}

/* ---------- Garmin ---------- */
const INSTALL='https://deploy.workers.cloudflare.com/?url=https://github.com/littleappshelf/second-wind/tree/main/garmin-relay';
const KEYS='https://connect.garmin.com/app/settings/personalApiToken';
const keyBox=`<label><span>Garmin key</span><input name="key" type="password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>`;
async function vSync(){
  const T=Garmin.T,h=head('Garmin sync','#/settings');
  if(Garmin.connected())return h+`<p>Connected. New runs from your watch come in when you open the app or pull down on Today or Activity, and tick off the workout planned for that day.</p><p class="mute">${T.synced?`Last synced ${new Date(T.synced).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}`:'Not synced yet'}</p>
    <button data-a="garmin-sync" class="primary wide">Sync now</button>
    <div class="note"><p>Your watch has to send the run to Garmin Connect first. A synced run you delete here stays on Garmin and won't come back.</p></div>
    <h2>Missing a run?</h2><p>This looks again at the five newest runs Garmin has for you, and shows what it finds.</p><button data-a="garmin-check">Check my newest runs</button><div id="found" role="status"></div>
    <h2>Change your Garmin key</h2><p>Keys last up to a year. When yours runs out, <a href="${KEYS}" target="_blank" rel="noopener">make a new one</a> and paste it here.</p>
    <form data-f="garmin">${keyBox}<p class="danger" id="err" role="alert"></p><button class="wide">Save key</button></form>
    <button data-a="garmin-off" class="plain danger">Disconnect</button>`;
  return h+`<p>Bring runs in from your watch automatically. It's free, and you set it up once, right here.</p>
  <h2>1. Install the go-between</h2><p>Garmin won't talk to web apps directly, so a small helper passes your runs along. It runs on your own free Cloudflare account and gets saved to your GitHub.</p>
  <a class="btn wide" href="${INSTALL}" target="_blank" rel="noopener">Install on Cloudflare</a>
  <p>Sign in, keep the suggested settings, and deploy. When it finishes, copy the address ending in <b>workers.dev</b>.</p>
  <form data-f="garmin"><label><span>Address</span><input name="url" inputmode="url" placeholder="second-wind.yourname.workers.dev" value="${esc((T.url||'').replace('https://',''))}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
  <h2>2. Add your Garmin key</h2><p>Choose <b>Create Key</b>, pick one year, then copy the key. Garmin shows it only once.</p>
  <a class="btn wide" href="${KEYS}" target="_blank" rel="noopener">Get a key from Garmin</a>
  ${keyBox}
  <div class="note warn"><p>This key can also read your Garmin health data, such as sleep and heart rate. Treat it like a password. second wind only uses it to fetch runs.</p></div>
  <p class="danger" id="err" role="alert"></p><button class="primary wide">Connect</button></form>
  <p><small>The first sync brings in runs from the last 90 days. The address and key stay on this device, aren't included in backups, and are only used through your own go-between. To cut off access at any time, delete the key on Garmin's page.</small></p>`;
}
async function onGarmin(f){
  const err=$('#err'),b=f.querySelector('button'),label=b.textContent,url=f.url?Garmin.address(f.url.value):Garmin.T.url;err.textContent='';
  if(!url)return err.textContent="That doesn't look like an address. It should end in workers.dev.";
  b.disabled=true;b.textContent='Connecting…';
  try{await Garmin.connect(url,f.key.value.trim())}
  catch(e){b.disabled=false;b.textContent=label;if(!(e instanceof Garmin.GarminError))throw e;err.textContent=e.message;return}
  await render();await ACT['garmin-sync']();
}
view.addEventListener('change',e=>{if(e.target.matches('[data-f=garmin] [name=url]')){const url=Garmin.address(e.target.value);if(url)Garmin.remember(url).catch(fail)}});
const soon=()=>S.plan?S.plan.workouts.filter(w=>w.date>=today()&&w.date<=C.addDays(today(),13)&&!w.done&&!w.skipped):[];
function vGarmin(){
  const n=soon().length;
  return head('Garmin watch','#/plan')+`<h2>Send workouts to the watch</h2>
  ${n?`<p>This saves your next two weeks as ${n} workout file${n===1?'':'s'} in one zip.</p><button data-a="watch-all" class="primary wide">Get workout files</button>`:'<p>Build a plan first, then its workouts can go to your watch.</p>'}
  <ol style="padding-left:1.3em"><li>Get the zip onto a computer, for example by AirDrop, email or a cloud folder, and unzip it.</li><li>Plug the watch in with its charging cable. On Windows it shows up in File Explorer. On a Mac, use a free app such as OpenMTP.</li><li>Copy the .fit files into the watch's <b>GARMIN/NewFiles</b> folder, then unplug it.</li><li>On the watch, open Run, then find them under Training, Workouts.</li></ol>
  <p><small>Try one file first to check your watch accepts it. If it doesn't show up, restart the watch, or copy the file into GARMIN/Workouts instead. Hard steps carry a pace range, and easy steps don't, so the watch won't nag you. If you change your plan or paces, send the files again.</small></p>
  <h2>Bring runs back</h2>${Garmin.connected()?'<p>Garmin sync is on, so new runs come in by themselves.</p>':'<p>Garmin sync can do this for you each time you open the app.</p>'}<a class="btn wide" href="#/sync">Garmin sync</a><h2>Or bring in one file</h2><ol style="padding-left:1.3em"><li>On the Garmin Connect website, open the run.</li><li>Open the gear menu and choose <b>Export File</b>. This keeps heart rate, and works for treadmill runs too.</li><li>Import that zip here. There's no need to unzip it.</li></ol>
  <label class="btn wide" style="margin:0">Import runs<input type="file" data-c="gpx" multiple></label>
  <p><small>The run counts towards the workout planned for that day.</small></p>`;
}

/* ---------- routing ---------- */
const ROUTES={today:vToday,plan:vPlan,workout:vWorkout,setup:vSetup,start:vStart,save:vSave,log:vLog,activity:id=>id?vRun(id):vActivity(),settings:vSettings,
  race:vRace,garmin:vGarmin,sync:vSync,strava:vStrava,edit:id=>{const r=S.runs.find(x=>x.id===id);return r?head('Edit run',`#/activity/${esc(id)}`)+runForm(r,'edit'):vActivity()}};
let lastPath,seq=0;
async function render(){
  if(pending&&location.hash!=='#/save')return location.replace('#/save'); // a finished run has to be saved or discarded first
  const [,name='today',arg]=decodeURIComponent(location.hash).split('/'),me=++seq,html=await (ROUTES[name]||vToday)(arg);
  if(me!==seq)return; // a newer screen was asked for while this one loaded
  view.innerHTML=html;
  const tab={today:'today',settings:'today',strava:'today',sync:'today',garmin:'plan',race:'plan',setup:'plan',plan:'plan',workout:'plan',start:'start'}[name]||'activity';
  document.querySelectorAll('#tabs a').forEach(a=>a.getAttribute('href')==='#/'+tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  document.documentElement.classList.toggle('pulls',pullable());
  document.body.classList.toggle('modal',name==='save'&&!!pending||isLive());
  if(lastPath!==location.hash){scrollTo(0,0);lastPath=location.hash}
  if(name==='setup')setupFields();
  if(name==='settings')fillVoices();
  if(!isLive()){
    if(name==='start'){gps.on=gpsNote;if(!indoor&&gps.id==null)startGps();gpsNote()}else if(gps.id!=null)stopGps();
  }
}
addEventListener('hashchange',render);
const finished=r=>{pending=r;$('#live').hidden=true;go('#/save')};

const ACT={
  start(b){const w=workout(b.dataset.id);begin({workout:w,goal:S.plan?.goal,indoor},finished)},
  async 'back-live'(){const x=await get('kv','live');pending=null;if(x)recover(x,finished);go('#/today')},
  async discard(){if(!confirm('Discard this run? It will not be saved.'))return;pending=null;await close();go('#/today')},
  async skip(b){const w=workout(b.dataset.id);w.skipped=!w.skipped;await savePlan();render()},
  async 'plan-del'(){if(!confirm('Delete this plan? Your runs are kept.'))return;S.plan=null;await savePlan();render()},
  async 'run-del'(b){const id=b.dataset.id,st=S.runs.find(r=>r.id===id)?.source==='strava';if(!confirm(st?'Hide this run? It stays on Strava.':'Delete this run? This cannot be undone.'))return;await (st?Strava.hide(id):removeRun(id));go('#/activity')},
  async 'fit-yes'(){S.settings.vdot=S.settings.suggest.vdot;delete S.settings.suggest;await saveSettings();render();toast('Paces updated')},
  async 'fit-no'(){delete S.settings.suggest;await saveSettings();render()},
  async watch(b){const w=workout(b.dataset.id);await share(F.fitName(w),'application/octet-stream',F.workoutFit(w,S.settings.vdot,S.plan.goal))},
  async 'watch-all'(){const ws=soon();await share(`workouts-${today()}.zip`,'application/zip',F.zip(ws.map((w,i)=>[F.fitName(w),F.workoutFit(w,S.settings.vdot,S.plan.goal,Date.now()+i*1000)])))},
  async unlink(b){const w=S.plan?.workouts.find(w=>w.done===b.dataset.id);if(w){w.done=null;await savePlan();if(S.runs.find(r=>r.id===b.dataset.id)?.source==='strava')await Strava.setOwn(b.dataset.id,{nolink:true})}render()},
  async 'garmin-sync'(){
    toast('Syncing. The first time can take a few minutes…');
    try{const n=await Garmin.sync(FILES);toast(n?`${n} new run${n===1?'':'s'} from Garmin`:'Up to date')}
    catch(e){if(!(e instanceof Garmin.GarminError))throw e;toast(e.added?`${e.added} new run${e.added===1?'':'s'} so far. ${e.message}`:e.message)}
    if(location.hash==='#/sync')render();
  },
  async 'garmin-check'(b){
    const box=$('#found'),SAY={added:'Added just now',here:'Already in second wind',none:"Garmin has no recording for this one. If you typed it in by hand, use Add a past run under Activity. If not, it will be tried again.",still:'The recording has no distance. If you know how far you ran, enter it here.',sport:'The file is for a different sport.',empty:'The file has no run in it. It will be tried again.',damaged:'The file is damaged or in a format second wind doesn\'t know. It will be tried again.'};b.disabled=true;box.innerHTML='<p>Checking…</p>';
    try{
      const l=await Garmin.recheck(FILES);
      box.innerHTML=l.length?`<ul class="list" style="margin-top:12px">${l.map(x=>`<li><div class="t" style="padding:12px 14px"><b>${x.start?`${when(x.start)}, ${x.m?pretty(x.m,2):C.fmtTime(x.s)}`:'A run that couldn\'t come in'}</b><small>${SAY[x.why]||SAY[x.what]}</small>${x.why==='still'&&x.s>0?distanceForm(x.id):''}</div></li>`).join('')}</ul><p>If your run isn't in this list, Garmin hasn't passed it on yet. Check that it shows in Garmin Connect as a type of run.</p>`
        :"<p>Garmin has no runs for you in the last 90 days. Check that your runs show in Garmin Connect.</p>";
    }catch(e){box.innerHTML='';if(!(e instanceof Garmin.GarminError))throw e;toast(e.message)}
    b.disabled=false;
  },
  async 'garmin-skip'(b){await Garmin.skip(b.dataset.id);render()},
  async 'garmin-off'(){if(!confirm('Disconnect Garmin? Runs already here are kept.'))return;await Garmin.disconnect();render();toast('Disconnected')},
  async 'strava-sync'(){toast('Syncing…');const n=await syncStrava();toast(n?`${n} new run${n===1?'':'s'} from Strava`:'Up to date');render()},
  async 'strava-off'(){if(!confirm('Disconnect Strava? Its runs will be removed from this app. They stay on Strava.'))return;await Strava.disconnect();delete S.settings.suggest;await saveSettings();render();toast('Disconnected. Strava data on this device was deleted.')},
  async copy(){await navigator.clipboard.writeText($('#code').value);toast('Copied')},
  bar(b){barAt=+b.dataset.i;render()},all(){showAll=true;render()},
  'voice-test'(){window.speechSynthesis?.cancel();say('One kilometre. 5 minutes 30 seconds. Looking good.',true);toast("Can't hear it? Check the volume and turn off silent mode.")},
  async backup(){await share(`second-wind-${today()}.json`,'application/json',await backup())},
  async gpx(b){const r=S.runs.find(x=>x.id===b.dataset.id);await share(`run-${dayOf(r)}.gpx`,'application/gpx+xml',C.toGpx(r,await track(r.id)))},
};
view.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)Promise.resolve(ACT[b.dataset.a]?.(b)).catch(fail)});
view.addEventListener('submit',e=>{e.preventDefault();const f=e.target;
  ({setup:onSetup,run:onRun,garmin:onGarmin,
   distance:async f=>{
     const d=parseFloat(f.d.value.replace(',','.'));if(!(d>0&&d<500))return toast('Enter a distance, like 2.5');
     f.querySelector('button').disabled=true;
     try{const x=await Garmin.withDistance(f.dataset.id,d*C.unit(u()),FILES);toast(x.what==='added'?'Run added':x.what==='here'?'Already in second wind':"That run couldn't be added.");if(x.what!=='unreadable'){const c=$('[data-a=garmin-check]');return c?ACT['garmin-check'](c):render()}}
     catch(e){if(!(e instanceof Garmin.GarminError))throw e;toast(e.message)}
     f.querySelector('button').disabled=false;
   },
   race:async f=>{const p=S.plan,w=p.workouts.find(w=>w.type==='race');p.raceName=f.raceName.value.trim();p.place=f.place.value.trim();if(w)w.title=p.raceName||C.GOALS[p.goal];await savePlan();go('#/plan');toast('Race details saved')},
   strava:async f=>{location.href=await Strava.authorise(f.cid.value.trim(),f.secret.value.trim())},
   code:async f=>{const [c,s]=f.code.value.trim().split('.');await connect(c,s);render()},
   fitness:async f=>{const v=readFitness(f.rdist.value,f.rtime.value);if(!v)return $('#err').textContent='Check the time. Use minutes and seconds, like 27:30.';S.settings.vdot=v;delete S.settings.suggest;await saveSettings();render();toast('Paces updated')}})[f.dataset.f](f).catch(fail)});
view.addEventListener('change',async e=>{
  const t=e.target,c=t.dataset.c;
  if(t.name==='reason')setupFields();
  if(t.name==='goal'){
    setupFields();const f=t.form,g=t.value;
    if(C.RACES[g])f.raceDate.value=C.addDays(C.monday(today()),C.DEFAULT_WEEKS[g]*7-1);
  }
  try{
    if(t.name==='units'){S.settings.units=t.value;await saveSettings();render()}
    else if(c==='voice'||c==='autopause'||c==='map'){S.settings[c]=t.checked;await saveSettings()}
    else if(c==='voiceId'||t.name==='rate'){S.settings[c||'rate']=c?t.value:+t.value;await saveSettings();ACT['voice-test']()}
    else if(c==='indoor'){indoor=t.checked;if(indoor)stopGps();else startGps();gpsNote()}
    else if(c==='move'){
      const w=workout(t.dataset.id),o=S.plan.workouts.find(x=>x.date===t.value&&x!==w&&!x.done);
      if(o)o.date=w.date;w.date=t.value;S.plan.workouts.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);await savePlan();render();toast(`Moved to ${nice(w.date,{weekday:'long'})}`);
    }else if(c==='restore'&&t.files[0]){
      const n=await restore(await t.files[0].text()).catch(()=>null);render();toast(n===null?"That file isn't a second wind backup.":`${n} run${n===1?'':'s'} restored`);
    }else if(c==='gpx'&&t.files.length){toast('Importing…');await importFiles([...t.files]);t.value=''}
  }catch(x){fail(x)}
});
function fail(x){if(x instanceof Strava.StravaError)return toast(x.message);console.error(x);toast("That didn't save. Your phone may be out of storage.")}

/* ---------- pull down to sync, on Today and Activity ---------- */
const PULL=90,pullable=()=>(Garmin.connected()||Strava.connected())&&!isLive()&&!pending&&/^#\/(today|activity)?$/.test(location.hash||'#/');
let from=null,pulled=0,syncing=false;
function showPull(text,go=false){const e=$('#pull');e.hidden=!text;if(text&&e.textContent!==text)e.textContent=text;e.classList.toggle('go',go)}
addEventListener('touchstart',e=>{const t=e.touches[0];from=e.touches.length===1&&!syncing&&scrollY<=0&&pullable()?{x:t.clientX,y:t.clientY}:null;pulled=0},{passive:true});
addEventListener('touchmove',e=>{
  if(!from)return;
  const t=e.touches[0],y=t.clientY-from.y;
  if(e.touches.length>1||y<-8||scrollY>0||pulled===0&&Math.abs(t.clientX-from.x)>Math.max(12,y)){from=null;return showPull('')} // scrolling, zooming or swiping sideways
  pulled=y;showPull(y<24?'':y<PULL?'Pull down to sync':'Let go to sync',y>=PULL);
},{passive:true});
addEventListener('touchcancel',()=>{if(from){from=null;showPull('')}});
addEventListener('touchend',()=>{if(!from)return;from=null;if(pulled>=PULL&&pullable())pullSync();else showPull('')});
async function pullSync(){
  syncing=true;showPull('Syncing…',true);let n=0,text='';
  try{
    if(Garmin.connected())n+=await Garmin.sync(FILES);
    if(Strava.connected())n+=await syncStrava();
  }catch(e){n+=e.added||0;if(e instanceof Garmin.GarminError||e instanceof Strava.StravaError)text=e.message;else{console.error(e);text="That sync didn't work. Try again."}}
  finally{syncing=false;showPull('')}
  if(isLive()||pending)return;
  if(n&&quiet())render();
  const k=Garmin.waiting().length;if(k&&!n&&quiet())render();
  toast([n&&`${n} new run${n===1?'':'s'}`,k&&`${k===1?'A run needs':k+' runs need'} a distance, under Activity`,text].filter(Boolean).join('. ')||'Up to date');
}

/* ---------- open ---------- */
try{
  await load();await Strava.init();await Garmin.init();
  const stop=await fromStrava();
  const x=await get('kv','live');
  if(x){if(Date.now()-x.saved<864e5||x.k.dist>100||x.indoor)recover(x,finished);else await del('kv','live')}
  if(!stop){await render();autoSync()}
}catch(x){console.error(x);view.innerHTML='<h1>Storage is blocked</h1><p>second wind keeps your runs on this device, and this browser window won\'t allow it. Open it in a normal window, not a private one.</p>'}
// a new day, or coming back later: show the right date
let shown=today();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')autoSync();if(document.visibilityState==='visible'&&today()!==shown&&!isLive()&&!pending){shown=today();render()}});
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
