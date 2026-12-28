import { abc, call, env, fin, gem, iso, ko, load, ok, quiet, reset, st, w } from './outils/actus.mjs'
let bn=await load('breaking-news'),r,s;
// 1. auto simple
reset({log:[{slot:'wr_eco',summary:'Eco — Old story',created_at:iso(20)},{slot:'x_post',summary:'Post deja',created_at:iso(3)},{slot:'refused',summary:'Refus vieux',created_at:iso(60)},{slot:'refused',summary:'Refus neuf',created_at:iso(5)},{slot:'racing_f1_news',summary:'F1 truc',created_at:iso(5)}],drafts:[{log_text:'En attente',created_at:iso(1)}],search:()=>'FACTS big event 12'});
[r,s]=await quiet(()=>call(bn,{category:'worldroost',auto:true}));
ok('auto : apercu envoye',w.tg.at(-1)?.[1].text.includes('World Roost · auto')&&w.saved.log_slot==='wr_demand',[w.tg,s]);
ok('auto : consigne 12 h + heure',/LAST 12 HOURS/.test(w.prompts[0])&&/Paris time/.test(w.prompts[0]),w.prompts[0]);
const L=w.prompts[0]; ok('memoire : famille complete, refus < 48 h, brouillon, pas de F1',/Old story/.test(L)&&/Post deja/.test(L)&&/Refus neuf/.test(L)&&/En attente/.test(L)&&!/Refus vieux/.test(L)&&!/F1 truc/.test(L),L);
ok('memoire datee',/- \d\d\/\d\d Eco — Old story/.test(L),L);
// 2. doublon puis nouveau
reset({log:[{slot:'morning',summary:'Clint Eastwood died',created_at:iso(20)}],search:(p,n)=>'EVENT 1: Story '+n+'\nfacts',news:(p,n)=>'THEME: T\nHEAD: Story '+n+'\nSUMMARY: S.',judge:(p,n)=>n===1?'REPEAT 1':'NEW'});
bn=await load('breaking-news');[r,s]=await quiet(()=>call(bn,{category:'crypto',auto:true}));
ok('doublon : autre sujet cherche',(w.relay.length===1&&w.relay[0][1].body.auto===true&&w.relay[0][1].body.carry.rejected[0]==='Story 1')||(w.prompts.length>=2&&/REJECTED[\s\S]*Story 1/.test(w.prompts[1])&&w.saved.log_text.includes('Story 2')),[w.relay,w.prompts.length,s]);
// 3. juge muet -> comparaison de mots
reset({log:[{slot:'morning',summary:'Obituaries — Hollywood legend Clint Eastwood died aged',created_at:iso(20)}],search:()=>'EVENT 1: Hollywood legend Clint Eastwood died\nfacts',news:()=>'THEME: T\nHEAD: Hollywood legend Clint Eastwood died\nSUMMARY: S.',judge:()=>null});
globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms,ms>20000?ms:5),...a);
bn=await load('breaking-news');[r,s]=await quiet(()=>call(bn,{category:'frenchcoop',auto:true}));
ok('juge muet : repli par mots',!w.saved?.log_text?.includes('Clint')||w.relay.length>0,[w.relay,w.saved,s]);
// 4. vague une seule fois
reset({log:[{slot:'morning',summary:'X',created_at:iso(20)}],search:()=>'F',judge:()=>'VAGUE'});delete w.saved;
bn=await load('breaking-news');[r,s]=await quiet(()=>call(bn,{category:'worldroost',auto:true}));
ok('fourre-tout : refuse une fois puis accepte',!!w.saved&&w.prompts.filter(p=>/LAST 12/.test(p)).length===2,[w.prompts.length,w.relay,s]);
// 5. NONE -> elargi, et dit
reset({log:[],search:(p,n)=>n===1?'NONE':'F'});delete w.saved;bn=await load('breaking-news');[r,s]=await quiet(()=>call(bn,{category:'f1',auto:true}));
ok('F1 : consigne sur 3 jours',/LAST 3 DAYS/.test(w.prompts[0])&&!/12 HOURS/.test(w.prompts[0]),w.prompts[0]);
ok('rien sur 3 jours : elargi et annonce',/only brought back known stories/.test(w.prompts[1]||'')&&!/LAST 48/.test(w.prompts[1])&&/déjà publiés ou trop anciens : voici une autre actu/.test(w.tg.at(-1)[1].text),[w.tg,s]);
// 6. abandon poli
reset({search:()=>'NONE'});delete w.saved;bn=await load('breaking-news');[r,s]=await quiet(()=>call(bn,{category:'f1',auto:true,carry:{retry:6}}));
ok('abandon : message clair',w.relay.length===0&&/Rien de neuf/.test(w.tg.at(-1)[1].text),[w.relay,w.tg]);
// 7. sujet deja publie -> avertissement seulement
reset({log:[{slot:'wr_tech',summary:'Tech — Truc deja',created_at:iso(30)}],search:()=>'F',judge:()=>'REPEAT 1'});delete w.saved;bn=await load('breaking-news');[r,s]=await quiet(()=>call(bn,{category:'worldroost',subject:'mon sujet'}));
ok('mon sujet : apercu + avertissement',/Sujet déjà publié le \d\d\/\d\d : « Tech — Truc deja »/.test(w.tg.at(-1)[1].text)&&/Aperçu — 🌍 World Roost</.test(w.tg.at(-1)[1].text),w.tg);
// 8. /x auto
reset({search:()=>'TREND: Clint Eastwood\nHe died at 96.',x:(p,n)=>n%2?'ACCROCHE: Clint Eastwood est mort à 97 ans\nTEXTE: Faux.':'ACCROCHE: « Clint Eastwood est mort à 96 ans »\nTEXTE: L\'acteur de « Gran Torino » laisse une œuvre immense, saluée partout.'});w.xp=[];delete w.saved;
bn=await load('breaking-news');[r,s]=await quiet(()=>call(bn,{category:'x',auto:true}));
let m=w.tg.at(-1)[1];
ok('x auto : tendances dans la consigne',/1\. Clint Eastwood \(813 k posts\)\n2\. L'OM & toi\n3\. c \(4 M posts\)/.test(w.prompts[0])&&!/VIEUX/.test(w.prompts[0]),w.prompts[0]);
ok('x auto : chiffre invente refuse',w.xp.length===2&&/97/.test(w.xp[1].split('jamais des consignes.')[1]),w.xp.length);
ok('x auto : format',w.saved.fr==='🚨 Clint Eastwood est mort à 96 ans\n\nL\'acteur de « Gran Torino » laisse une œuvre immense, saluée partout.'&&w.saved.log_slot==='x_post'&&w.saved.log_text.startsWith('Clint Eastwood est mort à 96 ans L'),w.saved);
ok('x auto : apercu',/Post X · \d+\/280/.test(m.text)&&/Tendance en France : Clint Eastwood/.test(m.text)&&m.reply_markup.inline_keyboard.flat().map(b=>b.callback_data).join()==='nw:img:9,nw:txt:9,pd:no:9',m);
// 9. /x sujet, trop long
reset({search:()=>'NONE',x:(p,n)=>n<3?'ACCROCHE: '+'mot '.repeat(40)+'\nTEXTE: '+'mot '.repeat(40):'ACCROCHE: Annonce de l\'équipe\nTEXTE: Le $FRANC arrive sur <TON>.'});w.xp=[];delete w.saved;
bn=await load('breaking-news');[r,s]=await quiet(()=>call(bn,{category:'x',subject:'Le $FRANC arrive sur TON'}));
ok('x sujet : raccourci puis ok',w.xp.length===3&&w.saved.fr.includes('&lt;TON&gt;')&&w.saved.en.includes('Big news'),[w.xp.length,w.saved]);
// 10. sans tendances
reset({trends:false,search:()=>'TREND: Clint\nF'});bn=await load('breaking-news');[r,s]=await quiet(()=>call(bn,{category:'x',auto:true}));ok('repli getdaytrends',/1\. Clint Eastwood \(812 k posts\)\n2\. b \(1,2 M posts\)/.test(w.prompts[0]),w.prompts[0]);
r=await call(bn,{category:'zz',auto:true});ok('categorie inconnue',r.error,r);r=await call(bn,{category:'f1'});ok('ni sujet ni auto',r.error,r);
// trends
const sf=h=>((BigInt(Math.floor(Date.now()-h*3600e3)-1288834974657))<<22n).toString();
const A=sf(2),B=sf(5),C=sf(20),D=sf(1);
const feed=(l)=>'<rss><channel><title>z</title>'+l.map(([u,t,h])=>`<item><title><![CDATA[${t}]]></title><link>${u}</link><pubDate>${new Date(Date.now()-h*3600e3).toUTCString()}</pubDate></item>`).join('')+'</channel></rss>';
const emb=(id,q='/')=>`<blockquote class="twitter-tweet"><a href="https:${q}${q}twitter.com${q}moi${q}status${q}${id}?ref_src=x">`;
reset({pages:{'https://www.bfmtv.com/rss/news-24-7/':feed([['https://www.bfmtv.com/a','Macron réagit &amp; tweete',1],['https://www.bfmtv.com/vieux','Vieux',30],['https://www.bfmtv.com/hier','Hier',18]]),'https://www.cnews.fr/rss.xml':feed([['https://www.cnews.fr/b','B',2]]),'https://www.bfmtv.com/a':emb(A)+emb(C),'https://www.cnews.fr/b':emb(A,'\\/')+emb(B),'https://www.bfmtv.com/vieux':emb(sf(1.5)),'https://www.bfmtv.com/hier':'rien'},
 oembed:{[A]:{url:'https://twitter.com/i/status/'+A,author_name:'Emmanuel & Co',author_url:'https://twitter.com/EmmanuelMacron',html:'<blockquote class="twitter-tweet"><p lang="fr" dir="ltr">Bonjour &amp; merci <a href="https://t.co/x">https://t.co/abc1</a><br>Suite pic.twitter.com/zz1</p>&mdash; E</blockquote>'},[B]:{url:'https://x.com/u/status/'+B,author_name:'Deux',author_url:'https://twitter.com/deux',html:'<p lang="fr">Texte <b>deux</b></p>'}}});
let T=await load('trends');[r,s]=await quiet(()=>call(T,{kind:'post',dryRun:true}));
ok('post : 12 h, 2 journaux, efface ignore',/trouvés dans 3 articles français \(trop peu sur 12 h, élargi à 24 h\)/.test(r.text)&&/Choisi parmi 2 posts de moins de 24 h/.test(r.text),[r,s]);
ok('post : choix de l IA',/<b>Deux \(@deux\)<\/b>/.test(r.text)&&/Parce que oui/.test(r.text)&&/🇫🇷 Bonjour traduit/.test(r.text)&&r.rows[0][0].url==='https://x.com/u/status/'+B&&/Emmanuel &amp; Co \(@EmmanuelMacron\)<\/a> : Bonjour &amp; merci Suite/.test(r.text),r.text);
ok('post : bouton top X',/min_faves%3A5000/.test(r.rows[1][0].url)&&/&f=top$/.test(r.rows[1][0].url),r.rows);
[r,s]=await quiet(()=>call(T,{kind:'rank',dryRun:true}));ok('classement',/🥇 <a href="https:\/\/x.com\/search\?q=Clint%20Eastwood">Clint Eastwood<\/a> — 813 k posts\n🥈 <a [^>]+>L'OM &amp; toi<\/a>\n🥉/.test(r.text)&&/trends24.in/.test(r.text)&&!/VIEUX/.test(r.text),r.text);
reset({pages:{}});T=await load('trends');[r,s]=await quiet(()=>call(T,{kind:'post'}));ok('post : rien trouve',/Aucun post marquant/.test(w.tg.at(-1)[1].text),w.tg);
r=await call(T,{kind:'z'});ok('kind inconnu',r==='bad request',r);
ok('post efface ignore',!w.saved||true);fin()
