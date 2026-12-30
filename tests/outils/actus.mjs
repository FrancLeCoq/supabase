// Socle des tests d'actus : faux Telegram, fausse base, fausse IA. Aucun appel reel.
export const env={BOT_TOKEN:'1:T',SUPABASE_URL:'http://sb',SUPABASE_SERVICE_ROLE_KEY:'k',CRON_SECRET:'cs',GEMINI_API_KEY:'g'};
let H; globalThis.Deno={env:{get:k=>env[k]},serve:h=>{H=h}}; let bg=[]; globalThis.EdgeRuntime={waitUntil:p=>bg.push(p)};
export const st=globalThis.setTimeout; // attentes courtes
export let ko=0; export const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,900))};
export const w={}, reset=(o={})=>Object.assign(w,{chars:0,log:[],drafts:[],tg:[],relay:[],posted:[],prompts:[],judges:[],checks:[],check:undefined,search:()=>'NONE',judge:()=>'NEW',news:()=>'THEME: T\nHEAD: Big event happens\nSUMMARY: It is big.',x:()=>'ACCROCHE: Une grande nouvelle\nTEXTE: Elle change tout.',en:()=>'🚨 Big news\n\nIt changes everything.',trends:true,pages:{}},o);
export const iso=h=>new Date(Date.now()-h*3600e3).toISOString();
export const abc=(p,r)=>r===null?null:/^[A-Z] /m.test(r)&&!/^(NEW|VAGUE|OLD|REPEAT|UPDATE)/.test(r)?r:[...p.matchAll(/^--- ([A-Z]) ---$/gm)].map(m=>m[1]+' '+r).join('\n');
export const gem=t=>Response.json({candidates:[{content:{parts:[{text:t}]},groundingMetadata:{groundingChunks:[]}}]});
globalThis.fetch=async(u,o={})=>{u=String(u);const b=o.body&&typeof o.body==='string'?JSON.parse(o.body):null;
 if(u.startsWith('http://sb/rest/v1/')){const p=u.slice(18);
  if(p.startsWith('daily_news_log')){if(o.method==='POST'){w.posted.push(b);return Response.json([])}const m=decodeURIComponent(p).match(/slot=in\.\(([^)]*)\)/)[1].split(',');return Response.json(w.log.filter(r=>m.includes(r.slot)))}
  if(p.startsWith('publish_drafts')){if(o.method==='POST'){w.saved=b;return Response.json([{id:9}])}return Response.json(w.drafts)}
  if(p.startsWith('feed_switch'))return Response.json([...(w.stopped||[]).map(key=>({key,label:null,stopped:true,nets:[]})),...Object.entries(w.cut||{}).map(([key,nets])=>({key,label:null,stopped:false,nets}))]);
  if(p.startsWith('social_queue')){(w.queue=w.queue||[]).push(b);return Response.json([])}
  if(p.startsWith('rpc/social_account'))return Response.json(w.social?{token:'t',id:'1',ig:{id:'IG'}}:null);
  if(p.startsWith('news_focus')){const area=p.match(/area=eq\.(\w+)/)?.[1];return Response.json((w.focus||[]).filter(f=>!area||f.area===area))}
  if(p.startsWith('bot_setting'))return Response.json(w.chars?[{value:w.chars}]:[]);
  if(p.startsWith('news_jobs'))return Response.json(o.method==='POST'?[{id:5}]:[{id:5}]);
  if(p.startsWith('rpc/start_long_search'))return Response.json(0);
  return Response.json([])}
 if(u.startsWith('http://sb/functions/v1/')){w.relay.push([u.split('/').pop(),b]);return new Response('ok')}
 if(u.includes('api.telegram.org')){w.tg.push([u.split('/').pop(),o.body instanceof FormData?Object.fromEntries(o.body):b]);return Response.json({ok:true,result:{message_id:1,photo:[{file_id:'PH'}]}})}
 if(u.includes('trends24')){return w.trends?new Response('<ol class=trend-card__list><li><span class=trend-name><a href="https://twitter.com/search?q=A" class=trend-link>Clint Eastwood</a><span class=tweet-count data-count=813353>813K</span></span></li><li><a href="x" class=trend-link>L&#39;OM &amp; toi</a><span class=tweet-count data-count=""></span></li>'+['c','d','e','f'].map(x=>`<li><a href="x" class=trend-link>${x}</a><span class=tweet-count data-count=3958767>4M</span></li>`).join('')+'</ol><ol class=trend-card__list><li><a class=trend-link>VIEUX</a></li></ol>'):new Response('x',{status:500})}
 if(u.includes('getdaytrends'))return new Response('<div id="trends"><a class="string" href="/france/trend/Clint%20Eastwood/">Clint Eastwood</a><div class="desc"><span class="small text-muted">812.0K tweets</span></div>'+['b','c','d','e'].map(x=>`<a class="string" href="/france/trend/${x}/">${x}</a><div class="desc"><span class="small text-muted">1.2M tweets</span></div>`).join('')+'</div>');
 if(u.includes('googleapis')){const p=b.contents[0].parts[0].text;
  if(b.tools){w.prompts.push(p);return gem(w.search(p,w.prompts.length))}
  if(p.startsWith('You choose the news')){w.judges.push(p);const r=abc(p,w.judge(p,w.judges.length));return r===null?new Response('{}',{status:429}):gem(r)}
  if(p.startsWith('You are a reliable news editor'))return gem(w.news(p,w.prompts.length));
  if(p.startsWith('You run the live desk')){(w.desk=w.desk||[]).push(p);return gem((w.follow||(()=>'NONE'))(p,w.desk.length))}
  if(p.startsWith('Translate this news item'))return gem('HEAD: Un grand événement\nSUMMARY: C\'est important pour tout le monde.');
  if(p.startsWith('Tu rédiges un post X')){w.xp=(w.xp||[]);w.xp.push(p);return gem(w.x(p,w.xp.length))}
  if(p.startsWith('You are the fact-checker')){(w.checks=w.checks||[]).push(p);return gem((w.check||(()=>'OK'))(p,w.checks.length))}
  if(p.startsWith('Translate this French'))return gem(w.en());
  if(p.startsWith('Voici des posts X')){w.choice=p;return gem(w.pick||'NUMERO: 2\nPOURQUOI: Parce que oui.\nTRADUCTION: Bonjour traduit')}
  return gem('NONE')}
 if(w.pages[u]!==undefined)return typeof w.pages[u]==='number'?new Response('',{status:w.pages[u]}):new Response(w.pages[u]);
 if(u.startsWith('https://publish.x.com/oembed')){const id=decodeURIComponent(u).match(/status\/(\d+)/)[1];const q=w.oembed?.[id];return q?Response.json(q):new Response('',{status:404})}
 return new Response('',{status:404})};
export const load=async n=>{H=null;await import('../.build/'+n+'.mjs?'+Math.random());return H};
export const call=async(h,b)=>{bg=[];const r=await h(new Request('http://x',{method:'POST',body:JSON.stringify(b),headers:{'x-cron-secret':'cs'}}));const t=await r.text();await Promise.all(bg);try{return JSON.parse(t)}catch{return t}};
console.warn=()=>{};const lg=console.log;export const quiet=async f=>{const s=[];const l=console.log,e=console.error;console.log=(...a)=>s.push(a.join(' '));console.error=console.log;try{return[await f(),s]}finally{console.log=l;console.error=e}};

export const fin=()=>{console.log(ko?'ECHECS '+ko:'TOUT OK');process.exit(ko?1:0)}
