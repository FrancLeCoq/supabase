// /podcast : sujet, duree, relecture, retouche, voix, publication, retrait. Owner seulement.
import {msg,cb,tg,net,db,O} from './outils/complet.mjs'
let ko=0;const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,900))}
const textes=()=>tg.map(t=>t[1]?.text||t[1]?.caption||'').join('\n|'),boutons=()=>tg.flatMap(t=>t[1]?.reply_markup?.inline_keyboard||[]).flat().map(b=>b.callback_data||b.url),lance=()=>net.filter(n=>n[1].endsWith('/functions/v1/podcast')).map(n=>n[2]),pend=()=>db.admin_pending[0]?.action
const P=()=>db.podcasts.at(-1),dit='FRANCIS: Bonjour.\nPAULINE: La saison compte vingt-quatre courses.\nFRANCIS: Et les sprints ?\nPAULINE: Dix, contre six avant.\nFRANCIS: À bientôt sur Le Coq Français.'
db.podcasts=[];db.admin_pending=[];db.feed_switch=[]
await msg({text:'/podcast'},42);ok('un autre que le owner : rien',!/Nouveau podcast/.test(textes())&&!boutons().some(b=>/^pod:/.test(b||'')),tg)
await msg({text:'/podcast'});ok('le sujet est demande, 1 min 30 cochee',/De quoi on parle/.test(textes())&&boutons().includes('pod:t:60')&&boutons().includes('pod:t:120')&&pend()==='podcast:90',[tg,pend()])
await cb('pod:t:120');ok('duree changee sur place',tg.some(t=>t[0]==='editMessageText'&&/2 min/.test(t[1].text))&&pend()==='podcast:120',pend())
await msg({text:'Le calendrier 2027 de la F1'});let p=P();ok('sujet recu : episode ouvert, fonction lancee',p?.kind==='special'&&p.target===120&&p.subject==='Le calendrier 2027 de la F1'&&lance()[0]?.id===p.id&&!db.admin_pending.length,[p,net])
Object.assign(p,{id:p.id??1,status:'review',fr:{title:'F1 : le calendrier 2027',summary:'Vingt-quatre courses.',script:dit},en:{},facts:'x',tries:3,note:''})
const id=p.id
const {showScript,showSound}=await import('./.build/podbot.mjs')
tg.length=0;await showScript('1:T',p);ok('dialogue a relire : noms, longueur, quatre choix',/<b>Pauline<\/b> : La saison/.test(textes())&&/mots, environ/.test(textes())&&boutons().join()===['go','edit','again','no'].map(x=>'pod:'+x+':'+id).join(),tg)
await cb('pod:edit:'+id);ok('retoucher : le texte entier, a copier',/<code>TITRE: F1[^]*FRANCIS: À bientôt/.test(textes())&&pend()==='podtext:'+id,tg)
await msg({text:'bonjour'});ok('texte sans dialogue : explique, rien ne change',/Je ne retrouve pas/.test(textes())&&P().fr.script===dit&&pend()==='podtext:'+id,tg)
await msg({text:'TITRE: F1 : le calendrier\nRESUME: Court.\n'+dit+' '+'mot '.repeat(330)});ok('trop long : refuse avec le nombre de mots',/3\d\d mots/.test(textes())&&P().fr.script===dit,tg)
await msg({text:'TITRE: F1 : tout le calendrier 2027\nRESUME: Court.\n'+dit.replace('Dix','Onze')});ok('retouche gardee et remontree',P().fr.title==='F1 : tout le calendrier 2027'&&/Onze/.test(P().fr.script)&&P().status==='review'&&boutons().includes('pod:go:'+id)&&!db.admin_pending.length,P())
await cb('pod:go:'+id);ok('enregistrer : anglais puis voix',P().status==='translate'&&P().tries===0&&lance()[0]?.id===id,P())
await cb('pod:go:'+id);ok('double appui : rien ne part deux fois',!lance().length,net)
Object.assign(P(),{status:'listen',fr:{...P().fr,audio:id+'-fr-aa.mp3',seconds:92,photo:id+'-fr-bb.jpg'},en:{title:'F1 calendar',summary:'Short.',script:dit,audio:id+'-en-aa.mp3',seconds:95}})
tg.length=0;await showSound('1:T',P());ok('ecoute : image, deux sons, publier en dernier',tg.map(t=>t[0]).join()==='sendPhoto,sendAudio,sendAudio'&&tg[1][1].audio.endsWith('/public/podcasts/'+id+'-fr-aa.mp3')&&boutons().slice(0,9).join()===[0,3,5,9,17,33,65,129].map(n=>'pod:ch:'+id+':'+n).join()+',pod:pub:'+id+':1'&&/Publier : 🌐 site \+ 1 canal/.test(JSON.stringify(tg)),boutons())
await cb('pod:ch:'+id+':9');ok('Threads coche : rien ne part encore',P().status==='listen'&&boutons()[3]==='pod:ch:'+id+':1'&&boutons()[8]==='pod:pub:'+id+':9'&&/✅ 🧵 Threads/.test(JSON.stringify(tg))&&/site \+ 2 canaux/.test(JSON.stringify(tg))&&!lance().length,tg);await cb('pod:ch:'+id+':0');ok('tout decoche : site seulement',/site seulement/.test(JSON.stringify(tg)),tg)
await cb('pod:pub:'+id+':0');ok('publie : visible des maintenant',P().status==='ready'&&Math.abs(Date.parse(P().publish_at)-Date.now())<5000&&/publié/.test(textes())&&P().sent?.length===0&&!lance().length,P())
await cb('pod:no:'+id);ok('annuler apres coup : un podcast publie ne bouge pas',P().status==='ready',P())
await cb('pod:list');ok('liste des podcasts a retirer',boutons().includes('pod:off:'+id),tg)
await cb('pod:off:'+id);ok('retire du site, fichiers effaces',P().status==='cancelled'&&net.some(n=>n[0]==='DELETE'||/podcasts/.test(n[1])),[P(),net])
db.bot_setting=[{key:'news_chars',value:320}];await cb('pod:auto');ok('Auto : les trois points, et leurs reglages par defaut',boutons().join()==='pod:s:0,pod:s:1,pod:s:2,pod:duo:1,pod:menu'&&/Matin, 07h00<\/b>\n⏱️ 1 min 30, 2 min au plus\n📣 🌐 Site, 💬 General, 🧵 Threads, 📘 Facebook, 𝕏, 📸 Instagram, 🎵 TikTok/.test(textes())&&/Mi-journée, 14h00<\/b>\n[^\n]*\n📣 🌐 Site, 💬 General\n/.test(textes())&&/Soirée, 22h30/.test(textes())&&!db.admin_pending.length,tg)
await cb('pod:s:1');ok('Mi-journee : ses durees, ses canaux',/Mi-journée, 14h00/.test(textes())&&/1 min 30<\/b> en moyenne, <b>2 min/.test(textes())&&boutons().includes('pod:net:1:128')&&boutons().includes('pod:avg:1:up')&&boutons().at(-1)==='pod:auto',tg)
const regle=k=>db.bot_setting.find(x=>x.key==='pod_'+k)?.value
await cb('pod:on:1');ok('mi-journee arretee, pas les autres',/⏸️ Arrêté/.test(textes())&&regle('midday_on')===0&&regle('morning_on')===undefined,db.bot_setting);await cb('pod:on:1');ok('relance',/✅ Actif/.test(textes())&&regle('midday_on')===1)
await cb('pod:avg:1:up');await cb('pod:avg:1:up');ok('moyenne plus longue : le maximum suit',/2 min<\/b> en moyenne, <b>2 min 15/.test(textes()),tg);for(let i=0;i<4;i++)await cb('pod:max:1:up');ok('maximum borne a 2 min 30',regle('midday_max')===150,db.bot_setting)
for(let i=0;i<3;i++)await cb('pod:max:1:down');ok('maximum plus court : la moyenne suit',/1 min 30<\/b> en moyenne, <b>1 min 45/.test(textes()),tg)
await cb('pod:net:1:2');ok('canal ajoute a ce point seulement',/🌐 site, 💬 General, 🇫🇷 French Coop<\/b>/.test(textes())&&regle('midday_nets')===3&&regle('evening_nets')===undefined,tg);await cb('pod:net:1:256');await cb('pod:net:1:3');ok('canal inconnu : ignore',regle('midday_nets')===3);await cb('pod:net:2:128');ok('soiree sans TikTok',/Soirée, 22h30/.test(textes())&&/✅ 📸 Instagram/.test(JSON.stringify(tg))&&/⬜ 🎵 TikTok/.test(JSON.stringify(tg)),tg)
await cb('pod:duo:1');ok('voix changee',/Voix : <b>Achird et Despina/.test(textes()),tg);ok('la longueur des actus ne bouge pas',db.bot_setting.find(x=>x.key==='news_chars').value===320);db.bot_setting=[]
Object.assign(db.podcasts[0],{status:'listen',sent:null});await cb('pod:pub:'+id+':41');ok('General, Threads et X : la fonction part l\'envoyer',P().status==='ready'&&P().sent===null&&P().nets===41&&lance()[0]?.id===id&&/part dans 💬 General\./.test(textes())&&/sort sur 🧵 Threads, 𝕏 d'ici/.test(textes()),[P(),net]);Object.assign(db.podcasts[0],{sent:[{chat:-100,ids:[5,6]}],clip:'1-fr-v.mp4'});db.social_queue=[{n:'x',body:{copy:'podcast'+id+'-x'}},{n:'autre',body:{copy:'f1-x'}}];await cb('pod:off:'+id);ok('retire aussi de Telegram, et de la file des reseaux',tg.some(t=>t[0]==='deleteMessages'&&t[1].message_ids.join()==='5,6')&&db.social_queue.map(q=>q.n).join()==='autre'&&/déjà sur 🧵 Threads, 𝕏\. \/delete/.test(textes()),[tg,net])
await msg({text:'/podcast La nuit du Nouvel An'});ok('sujet colle a la commande',P().subject==='La nuit du Nouvel An'&&P().target===90&&lance().length===1,P())
await cb('pod:no:'+(P().id??2),42);ok('bouton par un autre : rien',P().status!=='cancelled',P())
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
