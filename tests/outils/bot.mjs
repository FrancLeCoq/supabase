// Socle des tests du bot : messages et boutons envoyes au vrai code, faux Telegram et fausse base.
import {register} from 'node:module'; register('./liens.mjs',import.meta.url);
const env={BOT_TOKEN:'1:T',SUPABASE_URL:'http://sb',SUPABASE_SERVICE_ROLE_KEY:'k',CRON_SECRET:'cs',GEMINI_API_KEY:'g'};
export let H;globalThis.Deno={env:{get:k=>env[k]},serve:h=>{H=h}};export let bg=[];globalThis.EdgeRuntime={waitUntil:p=>bg.push(p)};
import { db } from './supabase.mjs'
export { db }
export let tg=[],fn=[],rest=[];let edits=new Set();
globalThis.fetch=async(u,o={})=>{u=String(u);const b=typeof o.body==='string'?JSON.parse(o.body):null;
 if(u.includes('/functions/v1/')){fn.push([u.split('/').pop(),b,o.headers['x-cron-secret']]);return new Response('ok')}
 if(u.includes('/rest/v1/')){rest.push([o.method||'GET',u.split('/rest/v1/')[1].split('?')[0],b]);if(u.includes('post_reports'))return Response.json([{id:3}]);if(u.includes('social_account'))return Response.json({id:'x'});return Response.json([])}
 const m=u.split('/').pop();tg.push([m,b]);if(m==='editMessageText'||m==='editMessageReplyMarkup'){const k=JSON.stringify(b);if(edits.has(k))return Response.json({ok:false,description:'message is not modified'});edits.add(k)}
 return Response.json({ok:true,result:{message_id:7,chat:{id:1}}})};
await import('../.build/bot-handler.mjs')
// code secret : meme calcul que sign()
const code=await (await import('../.build/social.mjs')).sign('telegram-webhook');
export const O=6593812300;export const send=async(b,who=O)=>{bg=[];tg=[];fn=[];rest=[];db.ops.length=0;const r=await H(new Request('http://x',{method:'POST',headers:{'x-telegram-bot-api-secret-token':code},body:JSON.stringify(b)}));await Promise.all(bg);return r.status};
export const msg=(text,id=O)=>({message:{message_id:1,date:Date.now()/1000|0,chat:{id,type:'private'},from:{id,first_name:'F'},text}});
export const cb=(data,id=O,text='',kb=[])=>({callback_query:{id:'q',data,from:{id,first_name:'F'},message:{message_id:7,chat:{id,type:'private'},text,reply_markup:{inline_keyboard:kb}}}});
export let ko=0;export const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,900))};export const last=k=>tg.filter(t=>t[0]===k).at(-1)?.[1];
export const fin=()=>{console.log(ko?'ECHECS '+ko:'TOUT OK');process.exit(ko?1:0)}
