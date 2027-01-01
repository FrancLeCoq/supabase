// Crypto : Pump/Dump et actus.
let ko=0;const ok=(n,c,...v)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,...(c?[]:v.map(z=>JSON.stringify(z)?.slice(0,1500))))}
const st=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms||0,ms>14000?ms:3),...a)
let H,bg=[];globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'http://db':'cs'},serve:f=>{H=f}};globalThis.EdgeRuntime={waitUntil:p=>bg.push(p)};const E=[];console.error=(...a)=>E.push(a.join(' '));console.warn=()=>{};const L=console.log
let tgs=[],q=[],urls=[],dir=1,drafts=[],review=false,photo=false,titles=[],log=[]
const gem=t=>Response.json({candidates:[{content:{parts:[{text:t}]},groundingMetadata:{groundingChunks:[]}}]})
globalThis.fetch=async(u,i={})=>{u=String(u);const b=typeof i.body==='string'?JSON.parse(i.body):i.body instanceof FormData?Object.fromEntries(i.body):null;urls.push(u.split('?')[0])
 if(u.includes('api.telegram')){tgs.push([u.split('/').pop(),b]);return Response.json({ok:true,result:{message_id:tgs.length,...(u.endsWith('sendPhoto')?{photo:[{file_id:'P'}]}:{})}})}
 if(u.includes('social_queue')){q.push(b);return new Response(null,{status:201})}
 if(u.includes('publish_drafts')&&i.method==='POST'){drafts.push(b);return Response.json([{id:4}])}
 if(u.includes('rpc/social_account'))return Response.json({token:'t',id:'1'})
 if(u.endsWith('/functions/v1/photo-title')){const b=JSON.parse(decodeURIComponent(i.headers['x-title']));if(b.look)return Response.json({spots:[]});titles.push(b.title);return new Response(new Uint8Array(500))}
 if(u.includes('daily_news_log')&&i.method==='POST')log.push(b)
 if(u==='https://press.example/photo.jpg')return new Response(new Uint8Array(20000),{headers:{'content-type':'image/jpeg'}})
 if(u.startsWith('http://db'))return Response.json(i.method==='POST'?[{id:5}]:[])
 if(u.startsWith('https://press.example'))return Object.defineProperty(new Response('<html><head><title>Bitcoin rises 5% after Fed decision</title>'+(photo?'<meta property="og:image" content="https://press.example/photo.jpg">':'')+'<meta property="og:title" content="Bitcoin rises 5% after the Fed decision"><meta property="article:published_time" content="'+new Date().toISOString()+'"></head><body><p>'+'Bitcoin rises after the Fed decision, crypto markets grimpe. '.repeat(30)+'</p></body></html>',{headers:{'content-type':'text/html'}}),'url',{value:u});
 if(u.includes('coins/markets')&&u.includes('ids='))return Response.json(['bitcoin','ethereum','binancecoin','ripple','solana','the-open-network'].map((id,k)=>({id,price_change_percentage_24h:k-2.5})))
 if(u.includes('coins/markets'))return Response.json(Array.from({length:120},(_,k)=>({id:'c'+k,name:k?'Coin'+k:'MetaDAO',symbol:k?'c'+k:'meta',market_cap_rank:k+1,market_cap:9e8,total_volume:9e7,current_price:3,price_change_percentage_24h_in_currency:k?dir*1:dir*57.3,price_change_percentage_24h:k?dir*1:dir*57.3,price_change_percentage_7d_in_currency:5,price_change_percentage_30d_in_currency:5,high_24h:4,low_24h:2})))
 if(u.includes('coingecko'))return Response.json({id:'c0',asset_platform_id:'solana',platforms:{solana:'x'},categories:['DAO'],description:{en:'Futarchy.'},tickers:[]})
 if(u.includes('alternative.me'))return Response.json({data:[{value:'36',value_classification:'Fear'}]})
 if(u.includes('googleapis')){const p=b.contents[0].parts[0].text;if(p.startsWith('You are the photo editor'))return gem('1');if(p.startsWith('Translate this short'))return gem('Texte français traduit de façon assez longue pour être accepté sans souci, voilà.');if(b.tools)return gem(/crypto|market/i.test(p)?'Bitcoin rose 5% after the Fed decision on Wednesday, Reuters reports.':'NONE');if(/EN: </.test(p))return gem('EN: Markets rose after the Fed.\nFR: Les marchés montent après la Fed.\nSHORT: La Fed rassure.');if(/reliable news editor/.test(p))return gem('THEME: Crypto\nHEAD: Bitcoin rises 5%\nSUMMARY: It rose after the Fed decision.');if(/^Translate this news/.test(p))return gem('HEAD: Le bitcoin grimpe de 5 %\nSUMMARY: Il monte après la décision de la Fed.');if(/^You choose the news/.test(p))return gem('A NEW');return gem('Solana fundraising and governance platform using futarchy decision markets')}
 return new Response('',{status:404})}
const run=async(f,b)=>{H=null;bg=[];tgs=[];q=[];urls=[];drafts=[];titles=[];log=[];E.length=0;console.log=()=>{};await import('./.build/'+f+'.mjs?'+Math.random());const r=await H(new Request('http://x',{method:'POST',headers:{'x-cron-secret':'cs'},body:JSON.stringify(b)}));await Promise.all(bg);console.log=L;return r}
const plain=s=>s.replace(/<[^>]+>/g,''),dm=()=>tgs.filter(([m,b])=>b.chat_id===6593812300)
await run('daily-pump',{slot:'daily-fact-pump'});let m=tgs[0];
ok('pump : un seul message, texte, sans affiche',tgs.length===1&&m[0]==='sendMessage'&&m[1].message_thread_id===1490&&!urls.some(u=>/storage|dexscreener|pump\.fun|tonapi/.test(u)),tgs,E)
ok('pump : mise en page demandee',plain(m[1].text)==='📊 Top 500 Biggest crypto Gainer (Last 24h) :\n🔥 $META +57.3% 📈\n\n🪙 Token: MetaDAO\n🔷 Symbol: $META\n⛓️ Chain: Solana\n\n🧩 Project:\nSolana fundraising and governance platform using futarchy decision markets\n\n🚀 Catalyst:\nBitcoin rose 5% after the Fed decision on Wednesday, Reuters reports.',m[1].text)
L(plain(q[0]?.body.text||'')+'\n--- X :\n'+plain(q.find(z=>z.fn==='buffer')?.body.text||''))
ok('reseaux : 3, en francais, sans titre Cocorico',q.length===3&&q.every(z=>!/cocorico/i.test(z.body.text)&&!z.body.fileId),q);ok('aucun message prive',!dm().length)
dir=-1;await run('daily-pump',{slot:'daily-fact-pump-morning',kind:'dump'});ok('dump',tgs.length===1&&plain(tgs[0][1].text).startsWith('📊 Top 500 Biggest crypto Loser (Last 24h) :\n🔥 $META -57.3% 🔻\n\n🪙')&&/^📊 Plus forte baisse crypto du Top 500 \(24h\) :\n/.test(plain(q[0].body.text)),tgs,q,E)
const F={text:'Bitcoin rises 5% after the Fed decision on Wednesday.',model:'m',trace:[]},src=[{uri:'https://press.example/bitcoin-rises',title:'press.example'}];
for(const [kind,carry] of [['evening'],['morning',{found:{...F,sources:src}}],['midday',{found:{...F,sources:src}}]]){await run('daily-crypto',{kind,carry});const pub=tgs.filter(([,b])=>b.message_thread_id===1490);
 ok(kind+' : sans photo convaincante, texte seul dans Crypto Coop, aucun prive, 3 reseaux',pub.length===1&&tgs.length===1&&pub[0][0]==='sendMessage'&&!dm().length&&q.length===3&&!urls.some(u=>/storage/.test(u)),tgs,E,q);if(kind==='evening')L(plain(pub[0]?.[1].text||''))}
photo=true;
for(const kind of ['morning','midday']){await run('daily-crypto',{kind,carry:{found:{...F,sources:src}}});const pub=tgs.filter(([m,b])=>Number(b.message_thread_id)===1490);
 ok(kind+' : photo de l\'article avec son titre, un seul message dans Crypto Coop',pub.length===1&&pub[0][0]==='sendPhoto'&&pub[0][1].photo instanceof Blob&&/Bitcoin/.test(pub[0][1].caption)&&titles.length===2,tgs,titles,E);
 ok(kind+' : la photo part aussi sur les 4 reseaux, Instagram compris, et reste au journal pour le site',q.length===4&&q.every(z=>z.body.fileId)&&q.filter(z=>z.body.to==='instagram'&&z.body.copy==='crypto-instagram').length===1&&log[0]?.slot===kind&&JSON.stringify(log[0]).includes('press.example/photo.jpg'),q,log)}
await run('daily-crypto',{kind:'evening'});ok('evening : toujours sans photo',tgs.filter(([,b])=>b.message_thread_id===1490)[0]?.[0]==='sendMessage'&&!titles.length,tgs,titles);photo=false;
await run('daily-crypto',{kind:'morning',carry:{unverified:true,checks:4,found:{...F,sources:[]}}});const kb=dm().at(-1)?.[1];
ok('a valider : apercu sans image',tgs.length===1&&drafts[0]?.photo_file_id===null&&kb?.reply_markup.inline_keyboard.flat().map(b=>b.callback_data).join()==='nw:img:4,nw:txt:4,pd:no:4',tgs,E,drafts)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
