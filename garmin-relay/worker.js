/* second wind's go-between for Garmin. Runs on your own free Cloudflare Worker, because Garmin doesn't let web apps
   ask it for data directly. It hands over running activities only: nothing else your Garmin key can see gets out.
   The app sends your Garmin key with each request. The key is never stored or logged here, so there are no secrets to set. */
const APP='https://littleappshelf.github.io';
const GARMIN='https://personal.connectapi.garmin.com';

class Problem extends Error{constructor(code,status){super(code);this.status=status}}
let saved=null; // {key,token,until}: Garmin's tokens last a day, so one is reused while this Worker stays awake

async function token(key){
  if(saved?.key===key&&saved.until>Date.now())return saved.token;
  const r=await fetch(GARMIN+'/personalapitoken-service/personal-api/personal-api-key/token',{method:'POST',headers:{Authorization:`ApiKey ${key}`}});
  if(r.status===401||r.status===403)throw new Problem('key',502);
  if(r.status===429)throw new Problem('busy',503);
  if(!r.ok)throw new Problem('garmin',502);
  const text=(await r.text()).trim();let t=text;
  try{const j=JSON.parse(text);t=typeof j==='string'?j:j.access_token||j.accessToken||j.token}catch{}
  if(typeof t!=='string'||!t||/[\s<]/.test(t))throw new Problem('token',502);
  saved={key,token:t,until:Date.now()+36e5};
  return t;
}
async function garmin(key,path,again=true){
  const r=await fetch(GARMIN+path,{headers:{Authorization:`Bearer ${await token(key)}`}});
  if(r.status===401&&again){saved=null;return garmin(key,path,false)}
  if(r.ok)return r;
  if(r.status===429)throw new Problem('busy',503);
  if(r.status===404)throw new Problem('missing',404);
  throw new Problem(r.status===401||r.status===403?'key':'garmin',502);
}
const isRun=t=>!!t&&(t.typeId===1||t.parentTypeId===1||/running/.test(t.typeKey||''));

export default {
  async fetch(request,env){
    const headers={'Access-Control-Allow-Origin':env.APP_ORIGIN||APP,'Access-Control-Allow-Headers':'Authorization','Access-Control-Max-Age':'86400',Vary:'Origin','Cache-Control':'no-store'};
    const say=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json'}});
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(request.method!=='GET')return say({error:'method'},405);
    const url=new URL(request.url);
    if(url.pathname==='/')return new Response('second wind go-between is running.\n\nCopy this page\'s address into second wind, under Settings, Garmin sync.\n',{headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
    const key=(request.headers.get('Authorization')||'').match(/^Bearer (\S+)$/)?.[1];
    if(!key)return say({error:'key'},401);
    try{
      if(url.pathname==='/runs'){
        const from=url.searchParams.get('from');
        if(!/^\d{4}-\d\d-\d\d$/.test(from||''))return say({error:'date'},400);
        const list=await (await garmin(key,`/activitylist-service/activities/search/activities?activityType=running&startDate=${from}&limit=200`)).json();
        return say(list.filter(a=>isRun(a.activityType)).map(a=>({id:String(a.activityId),type:a.activityType.typeKey,m:a.distance||0,s:a.duration||0})));
      }
      const id=url.pathname.match(/^\/runs\/(\d{1,19})$/)?.[1];
      if(!id)return say({error:'missing'},404);
      const about=await (await garmin(key,`/activity-service/activity/${id}`)).json();
      if(!isRun(about.activityTypeDTO))return say({error:'missing'},404);
      const file=await garmin(key,`/download-service/files/activity/${id}`);
      return new Response(file.body,{headers:{...headers,'Content-Type':'application/zip'}});
    }catch(e){
      if(e instanceof Problem)return say({error:e.message},e.status);
      console.error(e);return say({error:'garmin'},502);
    }
  },
};
