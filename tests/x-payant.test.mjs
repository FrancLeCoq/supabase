// X payant ou gratuit : longueurs et envois.
let ko=0;const ok=(n,c,...v)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,...(c?[]:v.map(z=>JSON.stringify(z)?.slice(0,700))))}
const st=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms||0,ms>14000?ms:5),...a)
globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'http://db':'secret'},serve(){}};console.error=console.warn=()=>{}
let acc,plan,posts,tgs,saved,queue,ai,aiN,draft,refuse,q
const base=()=>({token:'t',id:'XID',org:'O',name:'coq',ig:{id:'IG'},tt:{id:'TT'},yt:{id:'YT'}})
const reset=(o={})=>{acc=base();plan='None';posts=[];tgs=[];saved=[];queue=[];ai='';aiN=0;draft=null;refuse=()=>'';q=[];Object.assign(acc,o)}
globalThis.fetch=async(u,i={})=>{u=String(u);const b=typeof i.body==='string'?JSON.parse(i.body):i.body
 if(u.includes('rpc/social_account'))return Response.json(['buffer','threads','facebook'].includes(b.p_name)?acc&&(b.p_name==='buffer'?acc:{token:'t',id:'1'}):null)
 if(u.includes('save_social_account')){saved.push(b.p_account);acc=b.p_account;return new Response(null,{status:204})}
 if(u.includes('social_queue')){queue.push(b);return new Response(null,{status:201})}
 if(u.includes('publish_drafts')||u.includes('scheduled_posts')){draft=b;return Response.json([{id:9,text:b.text,media:b.media,places:0,publish_at:null}],{status:201})}
 if(u.startsWith('http://db'))return Response.json([{id:1}])
 if(u.includes('api.telegram')){tgs.push([u.split('/').pop(),b]);return Response.json({ok:true,result:{message_id:5}})}
 if(u.includes('uploads.buffer'))return Response.json({id:'A'})
 if(u.includes('api.buffer')){q.push(b.query);if(plan==='panne')return new Response('x',{status:502})
  if(b.query.includes('createPost')){const e=refuse(b.variables.input);posts.push(b.variables.input);return Response.json({data:{createPost:e?{message:e}:{post:{id:'P'+posts.length}}}})}
  if(b.query.includes('organizations'))return Response.json({data:{account:{organizations:[{id:'O'}]}}})
  if(b.query.includes('posts('))return Response.json({data:{posts:{edges:[]},channels:[{id:'XID',isDisconnected:false,metadata:{subscriptionType:plan}},{id:'IG',isDisconnected:false,metadata:{}}]}})
  if(b.query.includes('channels('))return Response.json({data:{channels:[{id:acc?.newId||'XID',name:'coq',service:'twitter',type:'profile',isDisconnected:false,metadata:{subscriptionType:plan}}]}})
  return Response.json({data:{channel:{metadata:{subscriptionType:plan}}}})}
 if(u.includes('googleapis')){aiN++;return Response.json({candidates:[{content:{parts:[{text:ai}]}}]})}
 return Response.json({})}
const X=await import('./.build/xp.mjs'),B=await import('./.build/buffer-lib.mjs'),P=await import('./.build/post.mjs'),N=await import('./.build/social.mjs'),A=await import('./.build/ai.mjs')
const last=()=>tgs.at(-1)[1],btns=()=>last().reply_markup.inline_keyboard.flat().map(b=>b.text)
const run=async(m)=>{tgs=[];await X.checkXp('T',m)}
reset();await run();const CLE=',🔑 Changer la clé Buffer,↩️ Retour';ok('X gratuit : lien Buffer + revérifier',tgs[0][0]==='sendMessage'&&/X gratuit, d'après Buffer/.test(last().text)&&btns().join()==='🔗 Ouvrir Buffer,🔁 Revérifier'+CLE&&/<b>coq<\/b>/.test(last().text)&&last().reply_markup.inline_keyboard[0][0].url==='https://publish.buffer.com/settings/channels'&&!saved.length&&q.length===1,last(),q)
plan='Premium';await run(3);ok('revérifier : passe en payant',tgs[0][0]==='editMessageText'&&last().message_id===3&&acc.paid===true&&acc.ig.id==='IG'&&acc.token==='t'&&/💎 <b>X payant/.test(last().text)&&btns().join()==='🔁 Revérifier'+CLE,last(),acc)
saved=[];await run();ok('déjà payant : rien à enregistrer',!saved.length&&/💎 <b>X payant/.test(last().text));plan='None';await run();ok('abonnement fini : gratuit',acc.paid===false&&/🆓 <b>X gratuit/.test(last().text))
reset({paid:true});plan='panne';await run();ok('Buffer en panne : rien ne change',!saved.length&&/Vérification impossible.*\n\n.*💎 payant/.test(last().text)&&btns().join()==='🔁 Revérifier'+CLE,last())
reset();acc=null;await run();ok('sans compte X',/Aucun compte relié/.test(last().text)&&btns().join()==='🔑 Relier Buffer,↩️ Retour'&&!q.length,last())
reset();plan='PremiumPlus';await B.connectBuffer('k2');ok('clé Buffer : payant détecté dès la liaison',acc.paid===true&&acc.token==='k2',acc);reset({paid:true});await B.connectBuffer('k2');ok('clé Buffer : gratuit détecté',acc.paid===false,acc)
const LONG='🚨 '+'Une phrase entière sur Francis. '.repeat(25).trim()+'\n\nFin.',html='<b>'+LONG+'</b>\n\n📷 '+'Agence '.repeat(12).trim()
reset({paid:true});let r=await B.publishX(html,'PH');ok('payant : texte entier, credit et photo, sans IA',posts[0].text===LONG+'\n\n📷 '+'Agence '.repeat(12).trim()&&posts[0].assets.length===1&&!aiN&&r.link==='buffer:P1',posts,r)
reset();ai='Francis arrive.\n\nVersion courte.';r=await B.publishX(html,'PH');ok('gratuit : version courte',posts.length===1&&A.xSize(posts[0].text)<=280&&aiN===1,posts,aiN)
reset({paid:true});ai='Francis arrive.\n\nVersion courte.';refuse=p=>p.text.length>280?'Your post is too long. Maximum 280 characters':'';r=await B.publishX(html,'');ok('payant refuse : version courte',r.link&&posts.length===2&&posts[1].text==='Francis arrive.\n\nVersion courte.',posts,r)
reset({paid:true});refuse=()=>'Duplicate post';r=await B.publishX(LONG,'');ok('autre refus : pas de second envoi',posts.length===1&&r.error==='Duplicate post',posts,r)
reset({paid:true});let rep=await B.bufferReport();ok('soir : abonnement fini',acc.paid===false&&/plus d'abonnement/.test(rep[0])&&/^✅ X/.test(rep[1]),rep);rep=await B.bufferReport();ok('soir suivant : plus de message',/^✅ X/.test(rep[0]),rep)
reset();plan='Premium';rep=await B.bufferReport();ok('soir : passage en payant tout seul',acc.paid===true&&/X payant détecté/.test(rep[0])&&q.length===1,rep);saved=[];rep=await B.bufferReport();ok('déjà payant : silence',!saved.length&&/^✅ X/.test(rep[0]),rep)
const actu=()=>N.publishNews('T','crypto',{threadId:1,photo:null,en:'EN',fr:'FR'},{x:'COURT',full:'ENTIER'})
reset({paid:true});await actu();ok('actu payant : texte entier',queue.map(z=>z.fn+':'+z.body.text).join()==='threads:FR,buffer:ENTIER,facebook:FR',queue);reset();await actu();ok('actu gratuit : version X',queue[1].body.text==='COURT',queue)
const T=n=>'a'.repeat(n)
reset();ok('gratuit : 481 refuse',/480 au maximum.*\/reseaux/.test(await P.tooLong(T(481))));ok('gratuit : 480 accepte',await P.tooLong(T(480))==='');reset({paid:true});ok('payant : 4096 accepte',await P.tooLong(T(4096))==='')
reset({paid:true});await P.askPlaces('T',T(900),'');ok('900 caracteres : Threads retire, Telegram propose',!btns().some(b=>/Threads/.test(b))&&btns().some(b=>/ X$/.test(b))&&btns().some(b=>/General/.test(b))&&/900 caractères, trop long pour :\n• Threads \(500/.test(last().text)&&!/Instagram \(/.test(last().text),last())
await P.askPlaces('T',T(1200),'PH');ok('1200 avec photo : Telegram et Threads retires',!btns().some(b=>/Threads|General|TELEGRAM/.test(b))&&btns().some(b=>/Instagram/.test(b))&&/Telegram \(1024/.test(last().text),last())
const choix=async n=>(await P.choiceKeyboard(9,0,'video:V',T(n))).inline_keyboard.flat().map(b=>b.text).filter(b=>/^⬜/.test(b))
await P.askPlaces('T',T(2300),'video:V');ok('video : la question IA d abord',/est-elle faite par IA/.test(last().text)&&btns().length===3,btns());let c=await choix(2300);ok('2300 avec video : reste X, Facebook, YouTube',c.join()==='⬜ X,⬜ Facebook,⬜ YouTube'&&/trop long/.test(P.WHERE('video:V',T(2300))),c);c=await choix(400);ok('400 : tout propose, aucun avertissement',c.length===6&&!/trop long/.test(P.WHERE('video:V',T(400))),c)
reset({paid:true});ai='EN\n'+T(5000);r=await P.prepare(T(4000),'',1);ok('traduction trop longue : sans bouton',!r.error&&!(r.en&&r.fr),r)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
