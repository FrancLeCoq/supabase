// Memoire de 7 jours : actus, /post, programmes, brouillons refuses.
let ko=0;const L=console.log,ok=(n,c,...v)=>{if(!c)ko++;L(c?'ok ':'KO ',n,...(c?[]:v.map(z=>JSON.stringify(z)?.slice(0,1300))))}
const st=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms||0,ms>14000?ms:3),...a)
const bg=[];let H;globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'http://db':'cs'},serve:f=>{H=f}};globalThis.EdgeRuntime={waitUntil:p=>bg.push(p)};console.error=console.warn=console.log=()=>{}
let T,seq=1,refuse=false,ai='',prompts=[],search=[]
const reset=()=>{T={daily_news_log:[],scheduled_posts:[],publish_drafts:[]};refuse=false;ai='';prompts=[];search=[]}
const gem=t=>Response.json({candidates:[{content:{parts:[{text:t}]},groundingMetadata:{groundingChunks:[{web:{uri:'https://press.example/a',title:'press.example'}}]}}]})
const cmp=(v,f)=>{const m=f.match(/^(not\.)?(\w+)\.([\s\S]*)$/),x=m[3],V=v===null||v===undefined?null:String(v);let r=m[2]==='is'?V===null:m[2]==='eq'?V===x:m[2]==='neq'?V!==null&&V!==x:m[2]==='in'?x.slice(1,-1).split(',').includes(V):m[2]==='gte'?Date.parse(V)>=Date.parse(x):m[2]==='lte'?Date.parse(V)<=Date.parse(x):null;if(r===null)throw Error('filtre '+f);return m[1]?!r:r}
globalThis.fetch=async(u,i={})=>{u=String(u);const b=typeof i.body==='string'&&/^[\[{]/.test(i.body)?JSON.parse(i.body):null
 if(u.includes('api.telegram')){const m=u.split('/').pop();return Response.json(refuse&&b?.chat_id!==6593812300&&/^send/.test(m)?{ok:false}:{ok:true,result:{message_id:77,photo:[{file_id:'P'}]}})}
 if(u.includes('googleapis')){const p=b.contents[0].parts[0].text;if(b.tools){search.push(p);return gem(search.length<2?'Poll: 70% of French people have a bad opinion of Jean-Luc Mélenchon.':'Storm hits Brittany, 40,000 homes without power.')}
  prompts.push(p);if(/^Below is a social/.test(p))return ai?gem(ai):new Response('x',{status:500});if(/^You choose the news/.test(p)){const n=p.split('\n').find(l=>/^\d+\. .*(Mélenchon)/.test(l)),c=p.split('--- A ---')[1];return gem(n&&/Mélenchon/.test(c)?'A REPEAT '+parseInt(n):'A NEW')}
  if(/reliable news editor/.test(p))return gem(/Storm/.test(p)?'THEME: Weather\nHEAD: Storm hits Brittany and cuts power\nSUMMARY: 40,000 homes lost power.':'THEME: Politics\nHEAD: Jean-Luc Mélenchon rejected by 70% of French people\nSUMMARY: A new poll shows it.');if(/^Translate this news/.test(p))return gem('HEAD: Titre en français\nSUMMARY: Résumé en français.');return gem('NONE')}
 if(u.startsWith('https://press.example'))return new Response('<html><head><title>Storm hits Brittany and cuts power, Mélenchon poll French people</title><meta property="article:published_time" content="'+new Date().toISOString()+'"></head><body><p>'+'Storm hits Brittany and cuts power to homes. '.repeat(30)+'</p></body></html>',{headers:{'content-type':'text/html'}})
 if(u.includes('rpc/social_account'))return Response.json({token:'t',id:'1'})
 const m=u.match(/^http:\/\/db\/rest\/v1\/(\w+)\??(.*)$/);if(m&&T[m[1]]){const q=[...new URLSearchParams(m[2])].filter(([k])=>!['select','order','limit','on_conflict'].includes(k)),t=T[m[1]],hit=t.filter(r=>q.every(([k,f])=>cmp(r[k],f)))
  if(!i.method||i.method==='GET')return Response.json(hit);if(i.method==='POST'){const r={id:seq++,created_at:new Date().toISOString(),log_text:null,log_slot:null,publish_at:null,claimed_at:null,text:'',media:'',places:0,en:null,fr:null,error:null,...b};t.push(r);return Response.json([r])}
  if(i.method==='PATCH'){hit.forEach(r=>Object.assign(r,b));return Response.json(hit)}if(i.method==='DELETE'){T[m[1]]=t.filter(r=>!hit.includes(r));return Response.json(hit)}}
 return Response.json(i.method==='POST'?[{id:9}]:[])}
const {post,prog,news,pub,topics}=await import('./.build/nm.mjs')
const has=async(re,fam='news',p=true)=>(await news.published(fam,p)).filter(l=>re.test(l)),TG=1,X=4,row=()=>T.daily_news_log
// /post
reset();ai='FR\n';ai='FR\nPoll: 70% of French people dislike Mélenchon & co';await post.publishPost('t','🚨 Sondage : 70 % des Français ont une mauvaise opinion de Mélenchon & co','',TG|X|1<<8)
ok('post : inscrit une fois, en clair',row().length===1&&row()[0].slot==='post'&&/Mélenchon & co$/.test(row()[0].summary),row())
ok('post : vu par actus, F1/MotoGP et Hot',(await has(/Mélenchon/)).length===1&&(await has(/Mélenchon/,'racing')).length===1&&(await pub.ownerPosts(true)).length===1,await news.published('news'))
ok('post : date devant',/^\d\d\/\d\d /.test((await has(/Mélenchon/))[0]))
reset();await post.publishPost('t','Tempête en Bretagne : 40 000 foyers sans courant','',X);ok('sans Telegram : texte français inscrit',row()[0]?.summary==='Tempête en Bretagne : 40 000 foyers sans courant',row())
reset();await post.publishPost('t','','PH',TG|X);ok('photo sans texte : rien',!row().length)
reset();refuse=true;await post.publishPost('t','Une actu dans le vide et la nuit','',TG);ok('refus Telegram : rien inscrit',!row().length,row())
reset();await post.publishPost('t','Un post coquin pour la nuit et les amis','PH',TG|7<<8);ok('Golden Rooster : a part',row()[0].slot==='post_hot'&&!(await has(/coquin/)).length&&(await pub.ownerPosts(true)).length===1,row())
ok('rangs inchanges',topics.TOPICS.map(t=>t.name.replace(/^\S+ /,'')).join()==='General,French Coop,World Roost,Crypto Coop,Hot Wings,Formula 1,MotoGP,Golden Rooster'&&!topics.isAdult(X|7<<8&0)&&topics.isAdult(1|4<<8)&&!topics.isAdult(1|5<<8))
// « Publier plus tard »
reset();T.publish_drafts.push({id:5,en:'Le Louvre ferme ses portes pour un an',fr:'',photo_file_id:null,claimed_at:null,created_at:new Date().toISOString()});ok('/post pas encore date : ne compte pas',!(await has(/Louvre/)).length)
await prog.setLater('t','later:5:'+X+':3','demain 9h');const p=T.scheduled_posts[0];ok('le brouillon est devenu un post programme',p?.places===X&&!T.publish_drafts.length,T)
p.created_at=new Date(Date.now()-20*864e5).toISOString()
ok('programme : compte deja, meme prepare il y a 20 jours',(await has(/Louvre/)).length===1&&(await has(/Louvre/,'racing')).length===1);ok('alerte « deja publie » : seulement le publie',!(await has(/Louvre/,'news',false)).length)
const copy={...p};await prog.progButton('t','pl:yes:'+p.id,{message_id:3});ok('annule : ne compte plus',!T.scheduled_posts.length&&!(await has(/Louvre/)).length)
T.scheduled_posts.push({...copy,publish_at:new Date(Date.now()-1000).toISOString()});await prog.publishScheduled('t',copy.id);ok('parti : une seule fois, date du jour',!T.scheduled_posts.length&&row().length===1&&(await has(/Louvre/)).length===1&&(await has(/Louvre/))[0].slice(0,5)===new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',day:'2-digit',month:'2-digit'}).format(new Date()),row(),T.scheduled_posts)
T.scheduled_posts.push({...copy,places:1|7<<8});ok('programme coquin : a part',(await has(/Louvre/)).length===1&&(await pub.ownerPosts(true)).length===2)
// limites
reset();row().push({slot:'post',summary:'Vieux',created_at:new Date(Date.now()-7.1*864e5).toISOString()},{slot:'post',summary:'Récent',created_at:new Date(Date.now()-6*864e5).toISOString()},{slot:'wr_eco',summary:'Actu',created_at:new Date(Date.now()-7.0*864e5+9e6).toISOString()},{slot:'post',summary:'L'.repeat(900),created_at:new Date().toISOString()})
const l=await news.published('news');ok('7 jours, ordre et longueur',l.length===3&&/Actu/.test(l[0])&&/Récent/.test(l[1])&&l[2].length===306,l.map(x=>x.slice(0,40)))
// bout en bout
reset();row().push({slot:'post',summary:'🚨 70 % des Français ont une mauvaise opinion de Mélenchon',created_at:new Date().toISOString()})
const s=await news.findStory({mode:'scheduled',photo:false,topic:'general news',covered:await news.published('news'),prompt:'P'})
ok('actu automatique : sujet du post ecarte, autre sujet pris',s.ok&&/Storm/.test(s.item.head)&&s.trace.some(t=>/DEJA PUBLIE.*Mélenchon/.test(t))&&/Mélenchon/.test(search[0])&&/REJECTED[\s\S]*Mélenchon/.test(search[1]),s,search)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
