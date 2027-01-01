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
tg.length=0;await showSound('1:T',P());ok('ecoute : image, deux sons, publier en dernier',tg.map(t=>t[0]).join()==='sendPhoto,sendAudio,sendAudio'&&tg[1][1].audio.endsWith('/public/podcasts/'+id+'-fr-aa.mp3')&&boutons()[0]==='pod:put:'+id,tg)
await cb('pod:put:'+id);ok('publie : visible des maintenant',P().status==='ready'&&Math.abs(Date.parse(P().publish_at)-Date.now())<5000&&/publié/.test(textes()),P())
await cb('pod:no:'+id);ok('annuler apres coup : un podcast publie ne bouge pas',P().status==='ready',P())
await cb('pod:list');ok('liste des podcasts a retirer',boutons().includes('pod:off:'+id),tg)
await cb('pod:off:'+id);ok('retire du site, fichiers effaces',P().status==='cancelled'&&net.some(n=>n[0]==='DELETE'||/podcasts/.test(n[1])),[P(),net])
await cb('pod:daily:off');ok('points du jour arretes, puis relances',db.feed_switch.some(f=>f.key==='podcast'&&f.stopped)&&boutons().includes('pod:daily:on'),db.feed_switch);await cb('pod:daily:on');ok('relances',db.feed_switch.some(f=>f.key==='podcast'&&!f.stopped),db.feed_switch)
await msg({text:'/podcast La nuit du Nouvel An'});ok('sujet colle a la commande',P().subject==='La nuit du Nouvel An'&&P().target===90&&lance().length===1,P())
await cb('pod:no:'+(P().id??2),42);ok('bouton par un autre : rien',P().status!=='cancelled',P())
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
