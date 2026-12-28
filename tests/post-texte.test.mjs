// /post : texte du owner intact.
const st=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms||0,ms>14000?ms:5),...a);
globalThis.Deno={env:{get:(k)=>k==='SUPABASE_URL'?'http://db':'k'}};console.error=console.warn=()=>{}
let ai,tgs,nets,i18n,row,patched,deleted,aiCalls
globalThis.fetch=async(u,i={})=>{u=String(u);const b=typeof i.body==='string'&&i.body[0]==='{'?JSON.parse(i.body):i.body
 if(u.includes('generativelanguage')||u.includes('openrouter')||u.includes('groq')){aiCalls++;return ai?Response.json({candidates:[{content:{parts:[{text:ai}]}}],choices:[{message:{content:ai}}]}):new Response('x',{status:500})}
 if(u.includes('api.telegram')){const m=u.split('/').pop();tgs.push([m,b]);return Response.json({ok:true,result:{message_id:77,animation:{file_id:'N'},photo:[{file_id:'P'}],video:{file_id:'V'}}})}
 if(u.includes('social_account'))return Response.json({token:'t',id:'1',ig:{id:'9'},tt:{id:'2'},yt:{id:'3'},name:'x',data:{}})
 if(u.includes('news_i18n')){i18n.push(b);return new Response('[]')}
 if(u.includes('scheduled_posts')){if(i.method==='PATCH'){patched.push(b);return Response.json([row])}if(i.method==='DELETE'){deleted++;return Response.json([row])}return Response.json([row])}
 if(u.includes('post_reports'))return Response.json([{id:5}])
 if(u.includes('daily_news_log')){(globalThis.mem=globalThis.mem||[]).push(b);return new Response('[]')}
 nets.push([u.replace('http://db/',''),b]);return Response.json([{id:1}])}
const post=await import('./.build/post.mjs'),prog=await import('./.build/prog.mjs');let ko=0
const reset=(a)=>{ai=a;tgs=[];nets=[];i18n=[];patched=[];deleted=0;aiCalls=0};const ok=(n,c,...x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,...(c?[]:x.map(y=>JSON.stringify(y))))}
const sent=()=>[...new Set(nets.map(([u,b])=>JSON.stringify(b)).filter(s=>/gift|cadeau|😂|Joyeux|Merry/i.test(s)).map(s=>(s.match(/Best gift ever|Le plus beau cadeau|😂😂|Joyeux Noël à tous et à toutes|Merry Christmas/g)||[]).join('+')))].join('|')
const tgText=()=>{const c=tgs.find(([m])=>/^send(Message|Photo|Animation|Video)$/.test(m));return c&&(c[1].caption??c[1].text)};const btn=()=>/reply_markup/.test(JSON.stringify(tgs[0]?.[1]||''))
const T=1,ALL=126,EN='EN\nLe plus beau cadeau'
reset(EN);await post.publishPost('t','Best gift ever','',ALL&~96&~16);ok('reseaux seuls : original, aucune IA',sent()==='Best gift ever'&&!aiCalls&&!i18n.length,sent(),aiCalls,nets)
reset(EN);await post.publishPost('t','Best gift ever','animation:X',T|30);ok('Telegram + reseaux : original partout',sent()==='Best gift ever'&&tgText()==='Best gift ever'&&btn(),sent(),tgText(),tgs);ok('bouton francais en memoire',i18n[0]?.fr==='Le plus beau cadeau'&&i18n[0]?.en==='Best gift ever',i18n)
const fc=[...Array(12).keys()].find(i=>/French/.test(post.placesText(1|i<<8)));console.log('    French Coop = sujet',fc,post.placesText(1|fc<<8))
reset(EN);await post.publishPost('t','Best gift ever','',T|2|fc<<8);ok('French Coop : francais devant, Threads original',tgText()==='Le plus beau cadeau'&&sent()==='Best gift ever',tgText(),sent())
reset('');await post.publishPost('t','Best gift ever','',T|2|fc<<8);ok('French Coop, IA muette : original sans bouton',tgText()==='Best gift ever'&&!btn()&&sent()==='Best gift ever',tgText(),tgs)
reset('');await post.publishPost('t','Best gift ever','',T|2);ok('IA muette : publie quand meme',tgText()==='Best gift ever'&&sent()==='Best gift ever'&&!btn(),tgText(),sent())
reset('');await post.publishPost('t','😂😂','',T|2);ok('emojis seuls',tgText()==='😂😂'&&sent()==='😂😂',tgText(),sent())
reset('FR\nMerry Christmas');await post.publishPost('t','Joyeux Noël à tous et à toutes','',T|2);ok('francais : inchange',tgText()==='Joyeux Noël à tous et à toutes'&&sent()==='Joyeux Noël à tous et à toutes'&&i18n[0]?.en==='Merry Christmas',tgText(),sent())
reset(EN);await post.publishPost('t','','animation:X',T|2);ok('sans texte : ni traduction ni bouton, mais /delete le retrouvera',tgs.length>0&&!tgs[0][1].reply_markup&&i18n.length===1&&!i18n[0].fr&&!i18n[0].en&&!aiCalls,tgs,i18n)
reset(EN);ok('trop long',!await post.publishPost('t','a'.repeat(481),'',T|2)&&!nets.length)
// programme
row={id:3,text:'Best gift ever',media:'animation:X',places:T|2,home:null,en:null,fr:null,publish_at:null,claimed_at:null};reset(EN);await prog.progButton('t','ppgo:3:'+(T|2),{message_id:1});ok('postprog enregistre l original',patched[0]?.home==='en'&&patched[0].en==='Best gift ever'&&patched[0].fr==='Le plus beau cadeau',patched)
row={...row,home:'en',en:'Best gift ever',fr:'Le plus beau cadeau',publish_at:'2026-12-24T00:00:00Z'};reset(EN);await prog.publishScheduled('t',3);ok('postprog publie l original',tgText()==='Best gift ever'&&sent()==='Best gift ever'&&deleted===1&&!aiCalls,tgText(),sent())
row={...row,fr:''};reset(EN);await prog.publishScheduled('t',3);ok('postprog : traduction rattrapee',i18n[0]?.fr==='Le plus beau cadeau'&&sent()==='Best gift ever',i18n,sent())
reset('');await prog.publishScheduled('t',3);ok('postprog : IA toujours muette, part quand meme',tgText()==='Best gift ever'&&sent()==='Best gift ever'&&deleted===1,tgText(),sent())
row={id:7,text:'Joyeux Noël à tous et à toutes',media:'',places:127,home:'fr',en:'Merry Christmas',fr:'Joyeux Noël à tous et à toutes',publish_at:'2026-12-24T00:00:00Z',claimed_at:null};reset(EN);await prog.publishScheduled('t',7);ok('posts deja programmes : inchanges',tgText()==='Joyeux Noël à tous et à toutes'&&sent()==='Joyeux Noël à tous et à toutes',tgText(),sent())
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
