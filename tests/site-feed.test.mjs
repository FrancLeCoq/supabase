// Fil d'actu du site web : bonnes rubriques, bon texte, et jamais rien du groupe 18+ ni des sujets adultes.
let ko=0;const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,900))}
let H,calls=[],lus=[],down=false,clock=Date.parse('2026-12-28T12:00:00Z');Date.now=()=>clock
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'http://db',SUPABASE_SERVICE_ROLE_KEY:'cs',CRON_SECRET:'x'})[k]},serve:f=>{H=f}};console.error=()=>{}
const at=(m,ms=0)=>new Date(Date.parse('2026-12-28T12:00:00Z')-m*60000+ms).toISOString(),COOP=-1003842240104,ADULTE=-1003962771717
const T=(chat_id,message_id,m,nom,html=true)=>({chat_id,message_id,created_at:at(m),fr:nom+' FR',en:nom+' EN',html})
const base={
 daily_news_log:[['wr_eco',10],['people',20],['racing_f1_news',30],['racing_gp_news',40],['evening',50],['hot_wings',60],['hot',70],['hot',71],['post_hot',80],['refused',90],['slot_inconnu',95],['fr_eu',200],['post',100],['x_post',110],['post',3000]].map(([slot,m])=>({slot,image_url:slot==='wr_eco'?'https://presse/x.jpg':null,created_at:at(m,300)})),
 news_i18n:[T(COOP,1,10,'monde'),T(COOP,2,20,'people'),{...T(COOP,3,30,'f1'),photos:{fr:'FR3',en:'EN3'}},T(COOP,4,40,'gp'),T(COOP,5,50,'crypto'),T(COOP,6,60,'ailes'),T(ADULTE,7,70,'adulte <3',false),{...T(ADULTE,17,71,'x',false),fr:'Première scène anale',en:'First time anal scene'},T(ADULTE,18,80,'adulte prive',false),T(COOP,19,20,'sans html',false),T(COOP,8,80,'chaud'),T(ADULTE,9,10,'adulte2'),T(COOP,10,210,'trop ancien pour fr_eu'),T(COOP,11,100,'video'),{...T(COOP,12,100,'video'),created_at:at(100,-900)},T(COOP,13,110,'post X'),T(COOP,14,20,'retire')]}
// Telegram : 11 est une video, 13 un texte seul, 14 a ete supprime, 1 ne repond pas.
const page=x=>'<div class="tgme_widget_message_bubble">'+x+'</div>',tg={3:page('<a class="tgme_widget_message_photo_wrap" style="background-image:url(\'https://cdn4.telesco.pe/file/en.jpg\')">'),4:page('<a class="tgme_widget_message_photo_wrap" style="background-image:url(\'https://ailleurs.example/x.jpg\')"><div class="tgme_widget_message_photo" style="padding-top:56.25%">'),
 11:page('<a class="tgme_widget_message_video_player"><i class="tgme_widget_message_video_thumb" style="background-image:url(\'https://cdn4.telesco.pe/file/v.jpg\')"></i><div class="tgme_widget_message_video_wrap" style="width:720px;padding-top:133.33333%"><video src="https://cdn4.telesco.pe/file/v.mp4?token=a&amp;b=1" class="blured">'),13:page(''),14:page('<div class="tgme_widget_message_error">Post not found</div>'),6:page('<div class="message_media_not_supported">'),19:page('<div class="message_media_not_supported">')}
globalThis.fetch=async u=>{u=decodeURIComponent(String(u));if(u.startsWith('https://t.me/')){lus.push(u);const id=u.match(/LeCoqFrancis\/(\d+)\?embed=1$/)[1];return new Response(tg[id]||'',{status:tg[id]?200:500})}
 calls.push(u);if(down)return new Response('',{status:500})
 const q=new URL(u).searchParams;let rows=base[u.match(/rest\/v1\/(\w+)/)[1]]||[]
 if(q.get('slot'))rows=rows.filter(r=>q.get('slot').slice(4,-1).split(',').includes(r.slot))
 if(q.get('chat_id'))rows=rows.filter(r=>q.get('chat_id').slice(4,-1).split(',').includes(String(r.chat_id)))
 return Response.json([...rows].sort((a,b)=>b.created_at.localeCompare(a.created_at)))}
await import('./.build/site-feed.mjs')
const go=async(q='',method='GET')=>{const r=await H(new Request('http://x/'+q,{method}));return{s:r.status,cors:r.headers.get('access-control-allow-origin'),...(await r.json())}}
let r=await go();ok('six rubriques, du plus recent au plus ancien, un post en double une seule fois',r.s===200&&r.cors==='*'&&r.items.map(i=>i.id+i.rubrique).join()==='1world,2french,3f1,4motogp,5crypto,11francis,13francis',r)
ok('photo ou video selon Telegram, sinon selon le journal',r.items.filter(i=>i.media).map(i=>i.id+i.media).join()==='1photo,3photo,4photo,11video'&&r.items[5].lien==='https://t.me/LeCoqFrancis/11'&&!JSON.stringify(r).includes('presse'),r.items)
ok('message supprime sur Telegram : absent',!JSON.stringify(r).includes('retire'),r)
ok('72 h : la base n\'est lue que sur cette duree',calls.filter(c=>!/bot_setting|podcasts/.test(c)).every(c=>c.includes('created_at=gte.'+at(72*60))),calls)
ok('texte et lien du bon message',r.items[0].fr==='monde FR'&&r.items[0].en==='monde EN'&&r.items[0].lien==='https://t.me/LeCoqFrancis/1489/1'&&r.items[2].lien==='https://t.me/LeCoqFrancis/1631/3',r.items)
ok('rien d\'adulte',!/adulte|ailes|chaud|sans html/.test(JSON.stringify(r)),r)
ok('Telegram jamais interroge pour le groupe prive',!lus.some(u=>/\/(7|17|18)\?/.test(u)),lus)
ok('journal sans message proche : ignore',!r.items.some(i=>i.id===10),r)
// Adresses : la video et son image chez Telegram ; nos deux photos par le relais signe ; rien venu d'ailleurs.
{const d=JSON.parse(JSON.stringify(r.items)),v=d.find(i=>i.id===11);ok('video : adresse, image, proportions',v.video==='https://cdn4.telesco.pe/file/v.mp4?token=a&b=1'&&v.photo.fr==='https://cdn4.telesco.pe/file/v.jpg'&&v.ratio===1.333,v)
const f=d.find(i=>i.id===3);ok('photo titree dans chaque langue',f.media==='photo'&&/^http:\/\/db\/functions\/v1\/threads\/photo\.jpg\?f=FR3&t=\d+&s=[0-9a-f]{64}$/.test(f.photo.fr)&&f.photo.en.includes('f=EN3&'),f)
const g=d.find(i=>i.id===4);ok('adresse etrangere refusee, video sans adresse : media seul',g.media==='photo'&&!g.photo&&g.ratio===.563,g)}
r=await go('?hot=1');ok('Golden Rooster a part : ni Hot Wings, ni posts adultes, ni titres crus',r.items.map(i=>i.id+i.rubrique+i.media).join()==='7golden'&&r.items[0].lien==='https://t.me/c/3962771717/7'&&r.items[0].fr==='adulte &lt;3 FR',r)
calls=[];r=await go('?after='+at(25));ok('after : seulement les nouvelles, sans relire la base',r.items.map(i=>i.id).join()==='1,2'&&!calls.length,[r,calls])
r=await go('?after=nimporte');ok('after illisible : tout le fil',r.items.length===7,r)
r=await go('','POST');ok('POST refuse',r.s===405,r)
lus=[];clock+=120000;r=await go();ok('Telegram relu seulement pour les messages restes sans reponse',!lus.some(u=>/\/(11|13|14)\?/.test(u))&&lus.length>0,lus)
tg[11]=tg[14];clock+=600000;r=await go();ok('supprime apres coup : disparait du fil, le double prend sa place',r.items.map(i=>i.id).includes(12)&&!r.items.some(i=>i.id===11),r)
// Podcasts : seulement ce qui se lit et s'ecoute, jamais le script ni les articles ; absents de la rubrique 18+.
{clock+=3600000;base.podcasts=[{id:9,kind:'evening',publish_at:at(5),facts:'SECRET',fr:{title:'Titre',summary:'Court',script:'FRANCIS: SECRET',seconds:91,audio:'9-fr-ab.mp3'},en:{title:'Title',summary:'Short',script:'SECRET',seconds:95,audio:'9-en-ab.mp3',photo:'9-en-cd.jpg'},created_at:at(5)}]
const a=await go(),h=await go('?hot=1'),p=a.podcasts?.[0];ok('podcast : titre, resume, duree, son ; rien d\'autre',p?.kind==='evening'&&p.fr.audio==='http://db/storage/v1/object/public/podcasts/9-fr-ab.mp3'&&p.fr.seconds===91&&!('photo' in p.fr)&&p.en.photo.endsWith('9-en-cd.jpg')&&!JSON.stringify(a).includes('SECRET'),a.podcasts)
ok('podcasts absents de la page 18+',!h.podcasts,h);
{clock+=3600000;base.podcasts=[{...base.podcasts[0],id:10,kind:'morning',publish_at:new Date(Date.now()+600000).toISOString()},{...base.podcasts[0],publish_at:at(500)}];const r=await go('?reveil=1'),b=await go();ok('reveil : le point qui sort dans dix minutes, et rien que les podcasts',r.podcasts?.[0]?.id===10&&!r.items,r);ok('site : pas avant l\'heure',b.podcasts.length===1&&b.podcasts[0].id===9,b.podcasts)}
ok('podcast : pret, a l\'heure, 72 h au plus, 60 jours pour un podcast a theme',calls.some(c=>/podcasts\?status=eq.ready&or=\(publish_at\.gte\.[^,]*,and\(kind\.eq\.special,publish_at\.gte\.[^)]*\)\)&publish_at=lte\./.test(decodeURIComponent(c))))}
clock+=120000;down=true;r=await go();ok('base en panne : dernier fil connu',r.items?.length===7,r)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
