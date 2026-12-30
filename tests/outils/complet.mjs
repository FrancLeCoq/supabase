// Socle complet : le bot, la page d'envoi et les reseaux partagent une fausse base (REST et supabase-js),
// un faux stockage et un faux Telegram.
import { register } from 'node:module'
import crypto from 'node:crypto'
import { db } from './supabase.mjs'
register('./liens.mjs',import.meta.url)
export const O=6593812300,env={BOT_TOKEN:'1:T',SUPABASE_URL:'http://sb',SUPABASE_SERVICE_ROLE_KEY:'k',CRON_SECRET:'cs',GEMINI_API_KEY:'g'}
let H;globalThis.Deno={env:{get:k=>env[k]},serve:h=>{H=h}};export let bg=[];globalThis.EdgeRuntime={waitUntil:p=>bg.push(p)};console.error=console.warn=()=>{};
const st=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>st(f,ms>14000?ms:Math.min(ms||0,3),...a)
Object.assign(db,{uploads:[],scheduled_posts:[],post_reports:[],social:[]});export { db }
export const etat={files:{},sendOk:true,tgKind:'video',putOk:true,big:9e6}   // ce que Telegram et Supabase repondent
export let tg=[],net=[],calls=[];export let got=[];let id=6,sig=0
const J=(o,s=200)=>Response.json(o,{status:s})
function rest(u,m,b){const x=new URL(u),t=x.pathname.split('/').pop()
 if(u.includes('/rpc/')){if(t==='social_account')return J({token:'t',id:'1',renewed_at:new Date().toISOString(),org:'O',ig:{id:'IG'},tt:{id:'TT'},yt:{id:'YT'}});calls.push([t,b]);return new Response(null,{status:204})}
 const T=db[t]||(db[t]=[]),f=[...x.searchParams].filter(([k])=>!['on_conflict','select','order','limit','or'].includes(k)).map(([k,v])=>k.includes('->>')?r=>v.slice(4,-1).split(',').includes(String(r[k.split('->>')[0]]?.[k.split('->>')[1]])):r=>v.startsWith('eq.')?String(r[k])===v.slice(3):v==='is.false'?r[k]===false:v==='is.null'?(r[k]??null)===null:v.startsWith('like.')?new RegExp('^'+v.slice(5).replace(/[*]/g,'.*')+'$').test(r[k]):v.startsWith('in.(')?v.slice(4,-1).split(',').includes(String(r[k])):v.startsWith('lte.')?r[k]<=v.slice(4):v.startsWith('gt.')?r[k]!=null&&r[k]>v.slice(3):v==='is.true'?r[k]===true:true),hit=T.filter(r=>f.every(g=>g(r)))
 if(m==='POST'){if(x.searchParams.has('on_conflict')){const c=x.searchParams.get('on_conflict').split(',');for(const n of [b].flat()){const i=T.findIndex(r=>c.every(k=>String(r[k])===String(n[k])));i>=0?T[i]={...T[i],...n}:T.push({...n})}return new Response(null,{status:201})}const r={id:++id,...(t==='uploads'?{done:false,keep_until:'x'}:t==='scheduled_posts'?{places:0,publish_at:null,claimed_at:null,error:null,home:'fr',en:null,fr:null}:{}),...b};T.push(r);return J([r],201)}
 if(m==='PATCH'){hit.forEach(r=>Object.assign(r,b));return J(hit)}
 if(m==='DELETE'){if(x.searchParams.has('or'))return J([]);db[t]=T.filter(r=>!hit.includes(r));return J(hit)}
 return J(hit)}
globalThis.fetch=async(u,o={})=>{u=String(u);const m=o.method||'GET',b=typeof o.body==='string'?JSON.parse(o.body):o.body
 if(u.includes('/rest/v1/'))return rest(u,m,b)
 if(u.includes('/storage/v1/')){net.push([m,u,o.headers]);const p=u.split('/storage/v1/object/')[1].split('?')[0],n=p.split('/').pop()
  if(o.headers?.Authorization!=='Bearer k')return J({error:'x'},400)
  if(p.startsWith('upload/sign/'))return J({url:'/object/upload/sign/uploads/'+n+'?token=UP'});if(p.startsWith('sign/'))return etat.files[n]?J({signedURL:'/object/sign/uploads/'+n+'?token=RD'+(++sig)}):J({error:'not_found'},400)
  if(m==='POST'){if(!etat.putOk)return J({error:'full'},413);etat.files[n]=b.byteLength;return J({Key:n})}
  if(m==='HEAD')return etat.files[n]?new Response(null,{headers:{'content-length':String(etat.files[n])}}):new Response(null,{status:400})
  if(m==='DELETE'){b.prefixes.forEach(k=>delete etat.files[k]);return J([])}
  return new Response(new Blob([new Uint8Array(etat.files[n])]),{headers:{'content-type':'video/mp4'}})}
 if(u.includes('/file/bot1:T/')){got.push(u);return etat.big?new Response(new Uint8Array(etat.big)):new Response('x',{status:404})}
 if(u.endsWith('/getFile'))return J(etat.big?{ok:true,result:{file_path:'videos/f.mp4'}}:{ok:false});
 if(u.includes('api.telegram')||u.includes('/bot1:T')){const k=u.split('/').pop(),v=b instanceof FormData?Object.fromEntries(b):b;tg.push([k,v]);const own=v[etat.tgKind];
  if(!etat.sendOk&&/sendVideo|sendAnimation/.test(k))return J({ok:false});return J({ok:true,result:{message_id:70,chat:{id:1},...(b instanceof FormData?{[etat.tgKind]:{file_id:'NEW',mime_type:'video/mp4'}}:{})}})}
 if(u.includes('googleapis'))return J({candidates:[{content:{parts:[{text:'FR\nHello Francis'}]}}]})
 net.push([m,u,b instanceof URLSearchParams?Object.fromEntries(b):b]);if(u.includes('fields=status'))return J({status:'FINISHED',status_code:'FINISHED'})
 if(u.includes('uploads.buffer'))return J({id:'A'});if(u.includes('api.buffer'))return J({data:{createPost:{post:{id:'P'}}}});return J({id:'55',permalink:'https://x/y'})}
const E='../.build/';export const F={};for(const n of ['bot-handler','upload','threads','buffer','facebook','breaking-news','photo-title']){await import(E+n+'.mjs');F[n]=H}
const code=await (await import('../.build/social.mjs')).sign('telegram-webhook')
export const send=async b=>{bg=[];tg=[];net=[];calls=[];await F['bot-handler'](new Request('http://x',{method:'POST',headers:{'x-telegram-bot-api-secret-token':code},body:JSON.stringify(b)}));for(let i=0;i<bg.length;i++)await bg[i]}
export const M=1048576,msg=(o,who=O)=>send({message:{message_id:1,date:Date.now()/1000|0,chat:{id:who,type:'private'},from:{id:who,first_name:'F'},...o}}),cb=(data,who=O,on={})=>send({callback_query:{id:'q',data,from:{id:who,first_name:'F'},message:{message_id:7,chat:{id:who,type:'private'},text:'',reply_markup:{inline_keyboard:[]},...on}}})
export const vid=(mb,o={})=>({video:{file_id:'BIG',mime_type:'video/mp4',file_size:mb*M,duration:34},...o}),last=()=>tg.filter(t=>t[0]==='sendMessage').at(-1)?.[1],said=()=>tg.filter(t=>t[0]==='sendMessage').map(t=>t[1].text).join(' || '),btn=()=>last()?.reply_markup?.inline_keyboard?.flat()||[]
let ko=0;export const ok=(n,c,...x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,...(c?[]:x.map(z=>(JSON.stringify(z)||'').slice(0,900))))},pend=()=>db.admin_pending[0]?.action,U=()=>db.uploads.at(-1)
export const clear=()=>{for(const k of ['admin_pending','publish_drafts','uploads','scheduled_posts','post_reports','daily_news_log'])db[k]=[];etat.files={};etat.sendOk=true;etat.tgKind='video';etat.putOk=true;etat.big=9e6}
export const page=async(body,h={})=>{const r=await F.upload(new Request('http://x',{method:'POST',headers:h,body:JSON.stringify(body)}));return [r.status,await r.json(),r.headers.get('access-control-allow-origin')]}
export function init(uid,age=0){const p={auth_date:String((Date.now()/1000|0)-age),query_id:'q',user:JSON.stringify({id:uid,first_name:'F'})},k=crypto.createHmac('sha256','WebAppData').update('1:T').digest(),h=crypto.createHmac('sha256',k).update(Object.keys(p).sort().map(x=>x+'='+p[x]).join('\n')).digest('hex');return new URLSearchParams({...p,hash:h}).toString()}
export const vide=()=>{net=[];bg=[]},sansCopie=()=>{got=[]}
export const fin=()=>{console.log(ko?'ECHECS '+ko:'TOUT OK');process.exit(ko?1:0)}
