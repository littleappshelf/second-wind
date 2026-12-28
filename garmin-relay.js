/* second wind's go-between for Garmin. Runs on your own free Cloudflare Worker, because Garmin doesn't let web apps
   ask it for data directly. It hands over running activities only: nothing else your Garmin key can see gets out.

   Needs two secrets, set in Cloudflare under Settings, Variables and Secrets. Never write them in this file.
     GARMIN_KEY    your Garmin Connect Personal API key
     APP_PASSWORD  the password second wind shows you (16 characters or more) */
const APP='https://88k7d2cw27-spec.github.io';
const GARMIN='https://personal.connectapi.garmin.com';

class Problem extends Error{constructor(code,status){super(code);this.status=status}}
let saved=null; // {token,until}: Garmin's tokens last a day, so one is reused while this Worker stays awake

async function token(env){
  if(saved?.until>Date.now())return saved.token;
  const r=await fetch(GARMIN+'/personalapitoken-service/personal-api/personal-api-key/token',{method:'POST',headers:{Authorization:`ApiKey ${env.GARMIN_KEY.trim()}`}});
  if(r.status===401||r.status===403)throw new Problem('key',502);
  if(r.status===429)throw new Problem('busy',503);
  if(!r.ok)throw new Problem('garmin',502);
  const text=(await r.text()).trim();let t=text;
  try{const j=JSON.parse(text);t=typeof j==='string'?j:j.access_token||j.accessToken||j.token}catch{}
  if(typeof t!=='string'||!t||/[\s<]/.test(t))throw new Problem('token',502);
  saved={token:t,until:Date.now()+36e5};
  return t;
}
async function garmin(env,path,again=true){
  const r=await fetch(GARMIN+path,{headers:{Authorization:`Bearer ${await token(env)}`}});
  if(r.status===401&&again){saved=null;return garmin(env,path,false)}
  if(r.ok)return r;
  if(r.status===429)throw new Problem('busy',503);
  if(r.status===404)throw new Problem('missing',404);
  throw new Problem(r.status===401||r.status===403?'key':'garmin',502);
}
const isRun=t=>!!t&&(t.typeId===1||t.parentTypeId===1||/running/.test(t.typeKey||''));
const digest=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
/** Compares digests in full, so the time taken gives nothing away. */
async function allowed(request,env){
  const [a,b]=await Promise.all([digest((request.headers.get('Authorization')||'').replace(/^Bearer /,'')),digest(env.APP_PASSWORD.trim())]);
  let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  return diff===0;
}

export default {
  async fetch(request,env){
    const headers={'Access-Control-Allow-Origin':env.APP_ORIGIN||APP,'Access-Control-Allow-Headers':'Authorization','Access-Control-Max-Age':'86400',Vary:'Origin','Cache-Control':'no-store'};
    const say=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json'}});
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(request.method!=='GET')return say({error:'method'},405);
    const url=new URL(request.url),key=!!env.GARMIN_KEY?.trim(),password=(env.APP_PASSWORD||'').trim().length>=16;
    if(url.pathname==='/')return new Response(`second wind go-between is running.\n\nGARMIN_KEY: ${key?'set':'missing'}\nAPP_PASSWORD: ${password?'set':env.APP_PASSWORD?'too short, use 16 characters or more':'missing'}\n`,{headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
    if(!key||!password)return say({error:'setup'},500);
    try{
      if(!await allowed(request,env))return say({error:'password'},401);
      if(url.pathname==='/runs'){
        const from=url.searchParams.get('from');
        if(!/^\d{4}-\d\d-\d\d$/.test(from||''))return say({error:'date'},400);
        const list=await (await garmin(env,`/activitylist-service/activities/search/activities?activityType=running&startDate=${from}&limit=200`)).json();
        return say(list.filter(a=>isRun(a.activityType)).map(a=>({id:String(a.activityId),type:a.activityType.typeKey})));
      }
      const id=url.pathname.match(/^\/runs\/(\d{1,19})$/)?.[1];
      if(!id)return say({error:'missing'},404);
      const about=await (await garmin(env,`/activity-service/activity/${id}`)).json();
      if(!isRun(about.activityTypeDTO))return say({error:'missing'},404);
      const file=await garmin(env,`/download-service/files/activity/${id}`);
      return new Response(file.body,{headers:{...headers,'Content-Type':'application/zip'}});
    }catch(e){
      if(e instanceof Problem)return say({error:e.message},e.status);
      console.error(e);return say({error:'garmin'},502);
    }
  },
};
