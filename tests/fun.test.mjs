// /fun : choix, texte pret, jamais deux fois le meme.
let ko=0;const L=console.log,ok=(n,c,d)=>{if(!c)ko++;L((c?'ok  ':'KO  ')+n+(c?'':' '+JSON.stringify(d)?.slice(0,900)))};console.log=()=>{};console.warn=()=>{};const E=[];console.error=(...a)=>E.push(a.join(' '));
let H,bg=[];globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'http://db':'cs'},serve:f=>{H=f}};globalThis.EdgeRuntime={waitUntil:p=>bg.push(p)};
const id=(ago,n)=>String((BigInt(Date.now()-ago*3600000-1288834974657)<<22n)+BigInt(n)),now=h=>new Date(Date.now()-h*3600000).toUTCString();
const A=id(3,1),B=id(5,2),C=id(60,3),D=id(8,4);let ans='',spell='OK',log=[],tgs=[],logged=[],g=0,prompts=[],down=false,grounded=0,drafts=[],noDraft=false;
const item=(u,t,h)=>'<item><title>'+t+'</title><link>'+u+'</link><pubDate>'+now(h)+'</pubDate><description>Un village manie humour pour faire ralentir.</description></item>';
globalThis.fetch=async(u,i={})=>{u=String(u);const b=typeof i.body==='string'?JSON.parse(i.body):null;
 if(u.includes('api.telegram')){tgs.push(b);return Response.json(down?{ok:false}:{ok:true,result:{message_id:1}})}
 if(u.includes('daily_news_log')){if(i.method==='POST'){logged.push(b);return new Response(null,{status:201})}return Response.json(log.map(s=>({slot:'fun_post',summary:s,created_at:new Date().toISOString()})))}
 if(u.includes('publish_drafts')){drafts.push(b);return Response.json(noDraft?[]:[{id:44}])}
 if(u.startsWith('http://db'))return Response.json([]);
 if(u.includes('sudouest.fr/insolite'))return new Response('<rss>'+item('https://www.sudouest.fr/a','Un village manie humour : roulez plus vite',2)+item('https://www.sudouest.fr/old','Vieux',5)+'</rss>');
 if(u.includes('7sur7.be/insolite'))return new Response('<rss>'+item('https://www.7sur7.be/b','Hollande dans un clip',4)+'</rss>');
 if(u==='https://www.sudouest.fr/a')return new Response('<a href="https://twitter.com/village/status/'+A+'">x</a>');
 if(u==='https://www.sudouest.fr/old')return new Response('<a href="https://x.com/vieux/status/'+C+'">x</a>');
 if(u==='https://www.7sur7.be/b')return new Response('<a href="https://x.com/fh/status/'+B+'">x</a><a href="https://x.com/fh/status/'+D+'">x</a>');
 if(u.includes('publish.x.com')){const n=decodeURIComponent(u).match(/status\/(\d+)/)[1];if(n===D)return new Response('',{status:404});return Response.json({url:'https://twitter.com/i/status/'+n,author_name:n===A?'Mairie & Co':'François',author_url:'https://twitter.com/'+(n===A?'village':'fh'),html:'<blockquote><p>'+(n===A?'Roulez plus vite, il reste de la place au cimetière <a>pic.twitter.com/abc</a>':'Back to the future')+'</p></blockquote>'})}
 if(u.includes('googleapis')){const p=b.contents[0].parts[0].text;if(b.tools){grounded++;return Response.json({candidates:[{content:{parts:[{text:'NONE'}]}}]})}prompts.push(p);return Response.json({candidates:[{content:{parts:[{text:/proofreader/.test(p)?spell:ans}]}}]})}
 return new Response('',{status:404})};
const call=async b=>{bg=[];tgs=[];logged=[];prompts=[];const r=await H(new Request('http://x',{method:'POST',headers:{'x-cron-secret':'cs'},body:JSON.stringify(b)}));await Promise.all(bg);return r};
await import('./.build/trends.mjs');
const full='NUMERO: 1\nAUTRES: « 2 = Un ancien président joue dans un clip » ; 9 = rien\nPOURQUOI: Un panneau à l\'humour noir.\nTRADUCTION: AUCUNE\nTEXTE: « 🚨 Le panneau le plus honnête de France 😂 Roulez plus vite, il reste de la place… »\nANGLAIS: "🚨 The most honest sign in France 😂 & more"';
ans=full;let r=await call({kind:'fun',google:false}),m=tgs[0];
ok('un seul message, au proprietaire',r.status===202&&tgs.length===1&&m.chat_id===6593812300,tgs);
ok('auteur, texte, texte pret, credit',/Mairie &amp; Co \(@village\)/.test(m.text)&&/cimetière/.test(m.text)&&/<code>🚨 Le panneau le plus honnête de France 😂 Roulez plus vite, il reste de la place…<\/code>/.test(m.text)&&/cite @village/.test(m.text)&&/🎬/.test(m.text),m.text);
ok('pas de traduction pour un post francais',!/🇫🇷/.test(m.text),m.text);ok('autre idee amusante citee',/Aussi amusants/.test(m.text)&&/François \(@fh\)<\/a> : Un ancien président joue dans un clip(\n|$)/.test(m.text),m.text);
const k=m.reply_markup.inline_keyboard;ok('boutons : publier avec ou sans image, voir, autre idee, deux recherches X',k[0][0].callback_data==='nw:img:44'&&k[1][0].callback_data==='nw:txt:44'&&k[2][0].url.endsWith(A)&&k[2][1].callback_data==='tr:fun'&&k[3].every(b=>/^https:\/\/x\.com\/search\?q=.*native_video.*f=top/.test(b.url)),k);
ok('brouillon : deux langues, General, compte comme un post du owner',drafts.length===1&&drafts[0].fr==='🚨 Le panneau le plus honnête de France 😂 Roulez plus vite, il reste de la place…'&&drafts[0].en==='🚨 The most honest sign in France 😂 &amp; more'&&drafts[0].log_slot==='post'&&drafts[0].thread_id===0,drafts);
noDraft=true;await call({kind:'fun',google:false});ok('brouillon refuse : texte a copier quand meme',!/nw:/.test(JSON.stringify(tgs[0].reply_markup))&&/<code>🚨/.test(tgs[0].text),tgs);noDraft=false;drafts=[];await call({kind:'fun',google:false,dryRun:true});ok('essai a blanc : aucun brouillon',!drafts.length,drafts);await call({kind:'fun',google:false});
ok('post trop vieux ou efface : jamais propose',!prompts[0].includes('vieux')&&(prompts[0].match(/^\d+\. /gm)||[]).length===2,prompts[0]);ok('note pour ne pas le reproposer',logged.length===1&&logged[0].slot==='fun_post'&&logged[0].summary.startsWith(A),logged);
log=[A+' Mairie'];await call({kind:'fun',google:false});ok('deja propose : ecarte du choix',!prompts[0].includes('@village')&&prompts[0].includes('@fh'),prompts[0]);log=[];
ans='NUMERO: 0\nAUTRES: AUCUN\nPOURQUOI: rien';await call({kind:'fun',google:false});ok('rien de drole : dit franchement, avec les recherches X',/Rien de vraiment drôle/.test(tgs[0].text)&&tgs[0].reply_markup.inline_keyboard[0].length===2&&!logged.length,tgs);
ans='';await call({kind:'fun',google:false});ok('IA muette : message de repli',tgs.length===1&&/Rien de vraiment/.test(tgs[0].text),tgs);
ans=full;down=true;await call({kind:'fun',google:false});ok('Telegram refuse : rien de note',!logged.length,logged);down=false;
ans='NUMERO: 2\nAUTRES: AUCUN\nPOURQUOI: Clin d\'œil.\nTRADUCTION: Retour vers le futur\nTEXTE: Il a pris la DeLorean 😂';await call({kind:'fun',google:false});ok('post etranger : traduction affichee, sans « autres »',/🇫🇷 Retour vers le futur/.test(tgs[0].text)&&!/Aussi amusants/.test(tgs[0].text)&&!/🎬/.test(tgs[0].text),tgs[0].text);
r=await call({kind:'x'});ok('type inconnu refuse',r.status===400);ok('rien publie ailleurs, aucune erreur',!E.filter(e=>!/^tg /.test(e)).length,E);
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
