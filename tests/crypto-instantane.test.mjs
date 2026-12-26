// Crypto : texte trop long ou refuse.
let asks=[],ans=[];let ko=0;const ok=(n,c,...v)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,...(c?[]:v.map(z=>JSON.stringify(z)?.slice(0,1500))))}
const st=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms||0,ms>14000?ms:3),...a)
let H,bg=[];globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'http://db':'cs'},serve:f=>{H=f}};globalThis.EdgeRuntime={waitUntil:p=>bg.push(p)};const E=[];console.error=(...a)=>E.push(a.join(' '));console.warn=()=>{};const L=console.log
let tgs=[],q=[],urls=[],dir=1,drafts=[],review=false
const gem=t=>Response.json({candidates:[{content:{parts:[{text:t}]},groundingMetadata:{groundingChunks:[]}}]})
globalThis.fetch=async(u,i={})=>{u=String(u);const b=typeof i.body==='string'?JSON.parse(i.body):null;urls.push(u.split('?')[0])
 if(u.includes('api.telegram')){tgs.push([u.split('/').pop(),b]);return Response.json({ok:true,result:{message_id:tgs.length}})}
 if(u.includes('social_queue')){q.push(b);return new Response(null,{status:201})}
 if(u.includes('publish_drafts')&&i.method==='POST'){drafts.push(b);return Response.json([{id:4}])}
 if(u.includes('rpc/social_account'))return Response.json({token:'t',id:'1'})
 if(u.startsWith('http://db'))return Response.json(i.method==='POST'?[{id:5}]:[])
 if(u.startsWith('https://press.example'))return new Response('<html><head><title>Bitcoin rises 5% after Fed decision</title><meta property="og:title" content="Bitcoin rises 5% after the Fed decision"><meta property="article:published_time" content="'+new Date().toISOString()+'"></head><body><p>'+'Bitcoin rises after the Fed decision, crypto markets grimpe. '.repeat(30)+'</p></body></html>',{headers:{'content-type':'text/html'}})
 if(u.includes('coins/markets')&&u.includes('ids='))return Response.json(['bitcoin','ethereum','binancecoin','ripple','solana','the-open-network'].map((id,k)=>({id,price_change_percentage_24h:k-2.5})))
 if(u.includes('coins/markets'))return Response.json(Array.from({length:120},(_,k)=>({id:'c'+k,name:k?'Coin'+k:'MetaDAO',symbol:k?'c'+k:'meta',market_cap_rank:k+1,market_cap:9e8,total_volume:9e7,current_price:3,price_change_percentage_24h_in_currency:k?dir*1:dir*57.3,price_change_percentage_24h:k?dir*1:dir*57.3,price_change_percentage_7d_in_currency:5,price_change_percentage_30d_in_currency:5,high_24h:4,low_24h:2})))
 if(u.includes('coingecko'))return Response.json({id:'c0',asset_platform_id:'solana',platforms:{solana:'x'},categories:['DAO'],description:{en:'Futarchy.'},tickers:[]})
 if(u.includes('alternative.me'))return Response.json({data:[{value:'36',value_classification:'Fear'}]})
 if(u.includes('googleapis')){const p=b.contents[0].parts[0].text;if(p.startsWith('Translate this short'))return gem('Texte français traduit de façon assez longue pour être accepté sans souci, voilà.');if(b.tools)return gem(/crypto|market/i.test(p)?'Bitcoin rose 5% after the Fed decision on Wednesday, Reuters reports.':'NONE');if(/EN: </.test(p)){asks.push(p);return gem(ans[Math.min(asks.length-1,ans.length-1)])};if(/reliable news editor/.test(p))return gem('THEME: Crypto\nHEAD: Bitcoin rises 5%\nSUMMARY: It rose after the Fed decision.');if(/^Translate this news/.test(p))return gem('HEAD: Le bitcoin grimpe de 5 %\nSUMMARY: Il monte après la décision de la Fed.');if(/^You choose the news/.test(p))return gem('A NEW');return gem('Solana fundraising and governance platform using futarchy decision markets')}
 return new Response('',{status:404})}
const run=async(f,b)=>{H=null;bg=[];tgs=[];q=[];urls=[];drafts=[];E.length=0;console.log=()=>{};await import('./.build/'+f+'.mjs?'+Math.random());const r=await H(new Request('http://x',{method:'POST',headers:{'x-cron-secret':'cs'},body:JSON.stringify(b)}));await Promise.all(bg);console.log=L;return r}
const plain=s=>s.replace(/<[^>]+>/g,''),dm=()=>tgs.filter(([m,b])=>b.chat_id===6593812300)

const long='Trade truce progress and AI infrastructure interest drove global markets despite crypto extreme fear and weak volumes this week.';
const text=()=>tgs.map(([,b])=>b.text||'').join('\n');
ans=['EN: '+long+'\nFR: Une trêve commerciale porte les marchés.\nSHORT: La trêve rassure.','EN: Trade truce lifts markets.\nFR: Autre phrase.\nSHORT: Autre.'];
await run('daily-crypto',{kind:'evening'});ok('anglais trop long : redemande, jamais coupe',asks.length===2&&/Trade truce lifts markets\./.test(text())&&!/…/.test(text()),asks.length,text());
ok('la limite est expliquee',/too long: EN "Trade truce progress/.test(asks[1])&&/the limit is \d+/.test(asks[1]),asks[1]?.slice(-400));
ok('le bon francais du premier essai est garde',q.some(z=>/trêve commerciale porte/.test(z.body.text))&&!q.some(z=>/Autre phrase/.test(z.body.text)),q);
asks=[];ans=['EN: '+long+'\nFR: Une trêve.\nSHORT: La trêve.'];await run('daily-crypto',{kind:'evening'});ok('modele tetu : trois essais au plus, puis coupe',asks.length===3&&/…/.test(text()),asks.length);
asks=[];ans=['NONE'];await run('daily-crypto',{kind:'evening'});ok('rien a dire : un essai, message sans phrase',asks.length===1&&/Crypto Evening/.test(text()),asks.length);
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
