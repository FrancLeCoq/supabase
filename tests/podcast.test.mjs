// Podcasts : etapes, controle des faits, duree, jingle, un seul episode par point et par jour. Le vrai encodeur MP3 est utilise.
let ko=0;const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,900))}
let H,bg=[],rows=[],files=[],asked=[],dm=[],stop=[],clock=Date.parse('2027-01-02T17:00:00Z'),id=0
const st=setTimeout;globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms||0,ms>5000?ms:3),...a);Date.now=()=>clock;const dire=console.log;console.log=(...a)=>String(a[0])==='podcast'?0:dire(...a)
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'http://db',SUPABASE_SERVICE_ROLE_KEY:'k',CRON_SECRET:'cs',BOT_TOKEN:'1:T',GEMINI_API_KEY:'g'})[k]},serve:f=>{H=f}};globalThis.EdgeRuntime={waitUntil:p=>bg.push(p)};console.error=()=>{};console.warn=()=>{}
const J=(o,s=200)=>Response.json(o,{status:s}),mots=n=>Array.from({length:n},()=>'mot').join(' ')
const script=(n=40,l='TITRE|RESUME')=>{const[a,b]=l.split('|');return `${a}: Le fait du jour\n${b}: De quoi on parle.\nFRANCIS: Bonsoir, c’est le point du soir.\nPAULINE: ${mots(n)}\nFRANCIS: Et ensuite ?\nPAULINE: **${mots(n)}**\nFRANCIS: Et chez nous ?\nPAULINE: ${mots(n)}\nFRANCIS: À demain.`}
let IA={},secondes=80,sons=0;const pcm=s=>{const b=new Int16Array(24000*s);for(let i=24000;i<b.length-24000;i++)b[i]=6000*Math.sin(i/20);return Buffer.from(b.buffer).toString('base64')}
const rss='<rss><channel>'+Array.from({length:9},(_,i)=>`<item><title>Une decision importante numero ${i} au parlement</title><link>https://m${i}.fr/a${i}</link><pubDate>${new Date(clock-3600000).toUTCString()}</pubDate><description>${mots(60)}</description></item>`).join('')+'</channel></rss>'
const vrai=globalThis.fetch;globalThis.fetch=async(u,o={})=>{u=String(u);if(u.startsWith('data:'))return vrai(u);const m=o.method||'GET',b=typeof o.body==='string'?JSON.parse(o.body):o.body
 if(u.includes('/rest/v1/podcasts')){const q=[...new URL(u).searchParams].filter(([k])=>!['select','order','limit'].includes(k)),hit=rows.filter(r=>q.every(([k,v])=>v.startsWith('eq.')?String(r[k])===v.slice(3):v.startsWith('neq.')?String(r[k])!==v.slice(4):v.startsWith('gte.')?r[k]>=v.slice(4):v.startsWith('lt.')?r[k]<v.slice(3):true))
  if(m==='POST'){const r={id:++id,status:'facts',subject:'',target:90,facts:'',fr:{},en:{},note:'',tries:0,claimed_at:null,publish_at:null,created_at:new Date(clock).toISOString(),...b};rows.push(r);return J([r])}
  if(m==='PATCH'){hit.forEach(r=>Object.assign(r,b));return J(hit)}if(m==='DELETE'){rows=rows.filter(r=>!u.includes(String(r.id)));return J([])}return J([...hit].reverse())}
 if(u.includes('/rest/v1/feed_switch'))return J(stop);if(u.includes('/rest/v1/'))return J([])
 if(u.includes('/storage/')){if(m==='DELETE'){files=files.filter(f=>!b.prefixes.includes(f.n));return J([])}files.push({n:u.split('/podcasts/')[1],t:o.headers['Content-Type'],b:new Uint8Array(b)});return J({Key:'x'})}
 if(u.includes('api.telegram')){if(u.endsWith('sendAudio'))sons++;dm.push(b.text);return J({ok:true,result:{message_id:1}})}if(u.includes('/functions/v1/bot-handler')){dm.push(b);return J({})}
 if(u.includes('googleapis')){const model=u.match(/models\/([^:]+)/)[1],p=b.contents[0].parts.map(x=>x.text).join('\n');asked.push([model,p,b])
  if(model.includes('tts'))return IA.voix?IA.voix(model,b):J({candidates:[{content:{parts:[{inlineData:{data:pcm(secondes)}}]}}]})
  const say=t=>J({candidates:[{content:{parts:[{text:'reflexion',thought:true},{text:t}]}}]})
  if(/fact-checker of a news podcast/.test(p))return say((IA.controle||(()=>'OK'))(p));if(/^Translate this French podcast/.test(p))return say(script(40,'TITLE|SUMMARY'));if(/^Raccourcis/.test(p))return say(script(60));if(/^Ce dialogue/.test(p))return say(script(41))
  if(/^Tu écris/.test(p))return IA.ecrit?IA.ecrit(model,say):say(script(60));if(/news editor|sort press/.test(p))return say(/sort press/.test(p)?'A [1, 2, 3]: A decision in parliament':'1. [1, 2, 3] IMPACT 8: A decision in parliament');return say('NONE')}
 return new Response(/rss|feed|xml/.test(u)?rss:'<html><p>'+mots(200)+'</p></html>')}
await import('./.build/podcast.mjs')
const go=async b=>{bg=[];const r=await H(new Request('http://x',{method:'POST',headers:{'x-cron-secret':'cs'},body:JSON.stringify(b)}));const j=await r.text();await Promise.all(bg);return{s:r.status,j}}
let vie=0;const neuf=()=>import('./.build/podcast.mjs?'+ ++vie)   // une execution neuve, comme chaque minute
const jusqua=async(n=12)=>{for(let i=0;i<n;i++){const p=rows.at(-1);if(['ready','review','listen','failed'].includes(p.status))break;await neuf();await go({id:p.id})}return rows.at(-1)}
ok('sans le secret : refuse',(await H(new Request('http://x',{method:'POST',body:'{}'}))).status===403)
await go({kind:'evening'});let p=rows[0];ok('point du soir : 18h30 a Paris, articles lus',p.publish_at==='2027-01-02T17:30:00.000Z'&&/PRESS ARTICLES/.test(p.facts),p.publish_at)
rows.push({id:++id,kind:'evening',status:'voice_fr',subject:'',target:90,facts:'',fr:{title:'a',summary:'b',script:script()},en:{title:'a',summary:'b',script:script()},note:'',tries:0,claimed_at:null,publish_at:null,created_at:new Date(clock).toISOString()});await neuf();await go({id});await go({id})
ok('une seule voix par execution',rows.at(-1).status==='voice_en'&&rows.at(-1).fr.audio&&!rows.at(-1).en.audio,rows.at(-1).status);rows.pop();files=files.filter(f=>!f.n.startsWith(id+'-'))
{const {samples}=await import('./.build/pod-sound.mjs'),son=Buffer.from(new Int16Array([1,-2,300,-400]).buffer),bloc=(n,d)=>{const t=Buffer.alloc(8);t.write(n,0,'latin1');t.writeUInt32LE(d.length,4);return Buffer.concat([t,d,Buffer.alloc(d.length%2)])}
const wav=Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVE','latin1'),bloc('fmt ',Buffer.alloc(16)),bloc('data',son),bloc('C2PA',Buffer.alloc(9001,0xa7))])
ok('fichier WAV : seul le son est lu, pas les donnees rangees apres',[...samples(wav.toString('base64'))].join()==='1,-2,300,-400',samples(wav.toString('base64')).length);ok('son brut : lu tel quel',[...samples(son.toString('base64'))].join()==='1,-2,300,-400')}
{const {flows}=await import('./.build/pod-script.mjs'),d=(...l)=>l.join('\n'),ok4=d('FRANCIS: Bonsoir.','PAULINE: Un.','FRANCIS: Direction l’Inde.','PAULINE: Deux.','FRANCIS: À demain.')
ok('dialogue : chacun son tour, Francis ferme',flows(ok4,'evening')&&!flows(ok4+'\nFRANCIS: Encore.'.replace('FRANCIS','PAULINE'),'evening')&&!flows(ok4.replace('PAULINE: Deux.\n',''),'evening')&&!flows(ok4.replace('À demain.','Et ensuite ?'),'evening'))
const q=d('FRANCIS: Bonsoir.','PAULINE: Un.','FRANCIS: Où ?','PAULINE: Deux.','FRANCIS: Qui ?','PAULINE: Trois.','FRANCIS: Quand ?','PAULINE: Quatre.','FRANCIS: À demain.');ok('trois questions dans un point du jour : refuse ; permis dans un podcast sur un sujet',!flows(q,'evening')&&flows(q,'special'))}
p=await jusqua();ok('pret en cinq etapes : textes, deux sons',p.status==='ready'&&p.fr.script.startsWith('FRANCIS: ')&&!p.fr.script.includes('*')&&p.en.title==='Le fait du jour'&&files.length===2&&files.every(f=>f.t==='audio/mpeg'),{p,n:files.length})
ok('vrai MP3, 78 s de voix utile + jingles',files[0].b[0]===0xff&&(files[0].b[1]&0xe0)===0xe0&&p.fr.seconds>85&&p.fr.seconds<90&&Math.abs(files[0].b.length-p.fr.seconds*8000)<9000,[p.fr.seconds,files[0].b.length])
ok('le nom du son ne se devine pas',/^1-fr-[0-9a-f]{8}\.mp3$/.test(p.fr.audio),p.fr.audio)
const voix=asked.find(a=>a[0]==='gemini-3.8-flash-tts')[2];ok('deux voix, une par personnage',voix.contents[0].parts[0].speechMetadata.speaker==='Francis'&&voix.contents[0].parts[1].speechMetadata.speaker==='Pauline'&&voix.generationConfig.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs.length===2,voix)
let r=await go({kind:'evening'});ok('un seul point du soir par jour',rows.length===1&&/already/.test(r.j),r)
const demande=asked.find(a=>/^Tu écris/.test(a[1]))[1];ok('consigne : 1 min 30, nombre de mots, prochain rendez-vous',/225 et 255 mots/.test(demande)&&/une minute trente/.test(demande)&&/demain matin à huit heures/.test(demande),demande.slice(0,900))
// Modeles satures : le suivant ; erreurs : corrigees ou rien.
asked=[];IA={ecrit:(m,say)=>m==='gemini-helium'||m==='gemini-3.8-flash'?J({error:{}},503):say(script(60))};await go({kind:'morning'});p=await jusqua();ok('modele sature : le suivant ecrit',p.status==='ready'&&asked.filter(a=>/^Tu écris/.test(a[1])).at(-1)[0]!=='gemini-helium',asked.map(a=>a[0]))
ok('le point suivant sait ce qui a ete dit',asked.some(a=>/DÉJÀ DIT[^]*Le fait du jour/.test(a[1])))
let tour=0;IA={controle:()=>tour++?'OK':'WRONG: "821" = 812'};asked=[];await go({kind:'midday'});p=await jusqua();ok('erreur relevee : corrigee puis recontrolee',p.status==='ready'&&asked.some(a=>/^Ce dialogue[^]*821/.test(a[1])),p)
IA={controle:()=>'WRONG: "821" = 812'};dm=[];await go({kind:'midday',now:true});p=await jusqua(40);ok('faits jamais confirmes : pas d\'episode, le owner est prevenu',p.status==='failed'&&!p.fr.audio&&dm.length===1&&/pas pu être confirmés/.test(dm[0]),[p,dm])
// Duree : dialogue trop long raccourci, son trop long redit plus vite.
IA={ecrit:(m,say)=>say(script(120))};asked=[];await go({kind:'midday',now:true});p=await jusqua();ok('dialogue trop long : raccourci avant les voix',p.status==='ready'&&asked.some(a=>/^Raccourcis/.test(a[1])),p.status)
IA={voix:(m,b)=>J({candidates:[{content:{parts:[{inlineData:{data:pcm(/rapide|fast/.test(JSON.stringify(b))?100:130)}}]}}]})};await go({kind:'midday',now:true});p=await jusqua();ok('plus de 2 minutes : redit plus vite',p.status==='ready'&&p.fr.seconds<=120&&p.en.seconds<=120,[p.fr.seconds,p.en.seconds])
asked=[];IA={voix:(m)=>m==='gemini-2.5-flash-preview-tts'?J({candidates:[{content:{parts:[{inlineData:{data:pcm(60)}}]}}]}):J({error:{}},429)};await go({kind:'midday',now:true});p=await jusqua();ok('voix epuisees : les suivantes, avec les noms dans le texte',p.status==='ready'&&asked.some(a=>a[0].startsWith('gemini-2.5')&&/Francis: Bonsoir/.test(a[1])),asked.map(a=>a[0]))
// Podcast du owner : il relit, puis il ecoute.
IA={};dm=[];rows.push({id:++id,kind:'special',status:'write',subject:'La F1 en 2027',target:120,facts:'EVENT 1: F1',fr:{photo:'x.jpg'},en:{},note:'',tries:0,claimed_at:null,publish_at:null,created_at:new Date(clock).toISOString()})
p=await jusqua();ok('special : arret a la relecture, dialogue envoye, la photo reste',p.status==='review'&&/Enregistrer les voix|À vérifier|mots, environ/.test(dm.join())&&p.fr.photo==='x.jpg'&&asked.some(a=>/SUJET DEMANDÉ : La F1 en 2027/.test(a[1])),p)
p.status='translate';p=await jusqua();ok('special : arret a l\'ecoute',p.status==='listen'&&p.fr.audio&&p.en.audio&&sons===2,[dm,sons])
rows.push({id:++id,kind:'special',status:'facts',subject:'Le parlement vote la decision importante numero 3 https://m3.fr/a3',target:60,facts:'',fr:{},en:{},note:'',tries:0,claimed_at:null,publish_at:null,created_at:new Date(clock).toISOString()})
p=await jusqua();ok('sujet avec un lien : article lu, source gardee pour la photo',p.status==='review'&&/^SOURCES https:\/\/m3\.fr\/a3/.test(p.facts)&&/m3\.fr: mot/.test(p.facts),[p.status,p.facts.slice(0,300)])
p.status='translate';p=await jusqua();ok('sans photo trouvee, le podcast part quand meme',p.status==='listen'&&!p.fr.photo,p.fr)
stop=[{key:'podcast',stopped:true}];const avant=rows.length;await go({kind:'evening',now:true});ok('/stop : aucun point du jour',rows.length===avant);stop=[]
clock+=5*86400000;await go({clean:true});ok('menage : episodes et fichiers de plus de 4 jours effaces',!rows.length&&!files.length,[rows.length,files.length])
console.log(ko?ko+' ECHECS':'TOUT OK')
