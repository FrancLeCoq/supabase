// Fil d'actu du site web : bonnes rubriques, bon texte, et jamais rien du groupe 18+ ni des sujets adultes.
let ko=0;const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,900))}
let H,calls=[],down=false,clock=Date.parse('2026-12-28T12:00:00Z');Date.now=()=>clock
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'http://db',SUPABASE_SERVICE_ROLE_KEY:'cs'})[k]},serve:f=>{H=f}};console.error=()=>{}
const at=(m,ms=0)=>new Date(Date.parse('2026-12-28T12:00:00Z')-m*60000+ms).toISOString(),COOP=-1003842240104,ADULTE=-1003962771717
const T=(chat_id,message_id,m,nom,html=true)=>({chat_id,message_id,created_at:at(m),fr:nom+' FR',en:nom+' EN',html})
const base={
 daily_news_log:[['wr_eco',10],['people',20],['racing_f1_news',30],['racing_gp_news',40],['evening',50],['hot_wings',60],['hot',70],['post_hot',80],['refused',90],['slot_inconnu',95],['fr_eu',200]].map(([slot,m])=>({slot,created_at:at(m,300)})),
 news_i18n:[T(COOP,1,10,'monde'),T(COOP,2,20,'people'),T(COOP,3,30,'f1'),T(COOP,4,40,'gp'),T(COOP,5,50,'crypto'),T(COOP,6,60,'photo'),T(ADULTE,7,70,'adulte',false),T(COOP,8,80,'chaud'),T(ADULTE,9,10,'adulte2'),T(COOP,10,210,'trop ancien pour fr_eu')]}
globalThis.fetch=async u=>{u=decodeURIComponent(String(u));calls.push(u);if(down)return new Response('',{status:500})
 const q=new URL(u).searchParams;let rows=base[u.match(/rest\/v1\/(\w+)/)[1]]
 if(q.get('slot'))rows=rows.filter(r=>q.get('slot').slice(4,-1).split(',').includes(r.slot))
 if(q.get('chat_id'))rows=rows.filter(r=>'eq.'+r.chat_id===q.get('chat_id'))
 if(q.get('html'))rows=rows.filter(r=>r.html)
 return Response.json([...rows].sort((a,b)=>b.created_at.localeCompare(a.created_at)))}
await import('./.build/site-feed.mjs')
const go=async(q='',method='GET')=>{const r=await H(new Request('http://x/'+q,{method}));return{s:r.status,cors:r.headers.get('access-control-allow-origin'),...(await r.json())}}
let r=await go();ok('cinq rubriques, du plus recent au plus ancien',r.s===200&&r.cors==='*'&&r.items.map(i=>i.id+i.rubrique).join()==='1world,2french,3f1,4motogp,5crypto',r)
ok('texte et lien du bon message',r.items[0].fr==='monde FR'&&r.items[0].en==='monde EN'&&r.items[0].lien==='https://t.me/LeCoqFrancis/1489/1'&&r.items[2].lien==='https://t.me/LeCoqFrancis/1631/3',r.items)
ok('rien d\'adulte',!/adulte|photo|chaud/.test(JSON.stringify(r)),r)
ok('la base n\'est interrogee que sur The Chicken Coop',calls.filter(c=>c.includes('news_i18n')).every(c=>c.includes('chat_id=eq.'+COOP)),calls)
ok('journal sans message proche : ignore',!r.items.some(i=>i.id===10),r)
calls=[];r=await go('?after='+at(25));ok('after : seulement les nouvelles, sans relire la base',r.items.map(i=>i.id).join()==='1,2'&&!calls.length,[r,calls])
r=await go('?after=nimporte');ok('after illisible : tout le fil',r.items.length===5,r)
r=await go('','POST');ok('POST refuse',r.s===405,r)
clock+=120000;down=true;r=await go();ok('base en panne : dernier fil connu',r.items?.length===5,r)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
