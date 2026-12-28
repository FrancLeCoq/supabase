// /postauto (et ses raccourcis /f1 ... /x), /trend, boutons de publication, /commandes, /horaires.
import { bg, cb, db, fin, fn, H, last, msg, O, ok, rest, send, tg } from './outils/bot.mjs'
for(const [c,cat] of [['/f1','f1'],['/motogp','motogp'],['/worldroost','worldroost'],['/frenchcoop','frenchcoop'],['/crypto','crypto'],['/x','x']]){await send(msg(c));const m=last('sendMessage');const k=m?.reply_markup?.inline_keyboard?.[0];ok(c+' : 2 boutons',k?.length===2&&k[0].callback_data==='bn:auto:'+cat&&k[1].callback_data==='bn:man:'+cat&&!fn.length,[m,fn])}
const kb=k=>last(k)?.reply_markup?.inline_keyboard||[],datas=k=>kb(k).flat().map(b=>b.callback_data).join(),CATS=['f1','motogp','worldroost','frenchcoop','crypto','x']
await send(msg('/postauto'));ok('/postauto : la question, puis les six rubriques',/Qu'est-ce que ça concerne/.test(last('sendMessage').text)&&datas('sendMessage')===CATS.map(c=>'bn:pick:'+c).join()&&!fn.length,tg);
for(const c of CATS){await send(cb('bn:pick:'+c));const k=kb('editMessageText');ok(c+' choisi : automatique ou mon sujet, et retour',k[0]?.map(b=>b.callback_data).join()==='bn:auto:'+c+',bn:man:'+c&&k[0][0].text===(c==='x'?'📈 Tendance du moment':'🤖 Actu automatique')&&k[1]?.[0].callback_data==='bn:menu'&&!fn.length,tg)}
await send(cb('bn:menu'));ok('retour : les six rubriques, sur place',datas('editMessageText')===CATS.map(c=>'bn:pick:'+c).join()&&!last('sendMessage'),tg);
await send(cb('bn:man:f1'));ok('mon sujet : un retour aussi',datas('editMessageText')==='bn:pick:f1'&&db.admin_pending[0]?.action==='breaking:f1',tg);
await send(cb('bn:pick:f1',O,'autre'));ok('retour depuis mon sujet : plus rien d\'attendu',!db.admin_pending.length,db.admin_pending);await send(msg('bonjour'));ok('le message suivant n\'est pas pris pour un sujet',!fn.some(f=>f[0]==='breaking-news'),fn);
await send(msg('/postauto@FrancisLeCoqBot Hamilton <arrête> @F1'));const deja=last('sendMessage').text;ok('sujet deja ecrit : il ne manque que la rubrique',/« Hamilton &lt;arrête&gt; @F1 »/.test(deja)&&datas('sendMessage')===CATS.map(c=>'bn:sub:'+c).join()&&!fn.length,tg);
const lu=deja.replace(/<\/?b>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>');await send(cb('bn:sub:f1',O,lu));ok('rubrique choisie : redaction de ce sujet',fn.length===1&&fn[0][1].category==='f1'&&fn[0][1].subject==='Hamilton <arrête> @F1'&&!kb('editMessageText').length,[fn,tg]);
await send(cb('bn:sub:f1',O,lu));ok('double appui : une seule redaction',!fn.length,fn);
await send(msg('/postauto',42));ok('/postauto par un autre : rien',!tg.some(t=>/concerne/.test(t[1]?.text||'')),tg);await send(cb('bn:menu',42));ok('bouton par un autre : rien',!last('editMessageText'),tg);
await send(msg('/postauto '+'a<'.repeat(2000)));ok('sujet tres long : sous la limite de Telegram',last('sendMessage').text.replace(/&lt;/g,'<').replace(/<\/?b>/g,'').length<4096,last('sendMessage')?.text.length);
await send(msg('/f1 Hamilton arrête'));ok('sujet colle',fn[0]?.[0]==='breaking-news'&&fn[0][1].subject==='Hamilton arrête'&&fn[0][2]==='cs',fn);
await send(msg('/trend'));ok('/trend : 2 boutons',last('sendMessage')?.reply_markup?.inline_keyboard?.flat().map(b=>b.callback_data).join()==='tr:rank,tr:post',tg);
await send(cb('bn:auto:crypto'));ok('auto lance',fn.length===1&&fn[0][1].auto===true&&fn[0][1].category==='crypto'&&/12 dernières heures/.test(last('editMessageText').text),[fn,tg]);
await send(cb('bn:auto:crypto'));ok('double clic : rien',fn.length===0,fn);
await send(cb('bn:man:motogp'));ok('mon sujet : question',/quel sujet/.test(last('editMessageText').text)&&db.admin_pending[0]?.action==='breaking:motogp'&&!fn.length,[tg,db.admin_pending]);
await send(msg('Marquez gagne'));ok('reponse : redaction',fn[0]?.[1].category==='motogp'&&fn[0][1].subject==='Marquez gagne'&&!db.admin_pending.length&&/Breaking news MotoGP/.test(last('sendMessage').text),[fn,tg,db.admin_pending]);
await send(cb('bn:man:x'));await send(msg('Mon post'));ok('x : redaction',fn[0]?.[1].category==='x'&&/Post X/.test(last('sendMessage').text),[fn,tg]);
await send(cb('tr:rank'));ok('classement lance',fn[0]?.[0]==='trends'&&fn[0][1].kind==='rank',fn);await send(cb('tr:post'));ok('gros post lance',fn[0]?.[1].kind==='post',fn);
await send(cb('bn:auto:x',O,'📈 Tendances X en France · 10h',[[{}]]));ok('depuis le classement : texte garde',!last('editMessageText')&&last('editMessageReplyMarkup')&&fn[0]?.[1].category==='x'&&last('sendMessage'),[tg,fn]);
await send(cb('bn:auto:f1',42));ok('un autre que le owner : rien',!fn.length&&!last('editMessageText'),[tg,fn]);await send(msg('/trend',42));ok('/trend par un autre : rien',!last('sendMessage')?.reply_markup?.inline_keyboard?.flat().some(b=>/^tr:/.test(b.callback_data||'')),tg);
await send(msg('/fun'));ok('/fun : une recherche, a la demande',fn.length===1&&fn[0][0]==='trends'&&fn[0][1].kind==='fun'&&/post fun/.test(last('sendMessage').text),[fn,tg]);
await send(msg('/fun',42));ok('/fun par un autre : rien',!fn.length,fn);
await send(cb('tr:fun',O,'😂 Le post fun',[[{text:'👀 Voir',url:'https://x.com/1'},{text:'🔁',callback_data:'tr:fun'}]]));ok('une autre idee',fn[0]?.[1].kind==='fun'&&last('editMessageReplyMarkup').reply_markup.inline_keyboard.flat().length===1,[fn,tg]);
const dr=()=>{db.publish_drafts=[{id:9,en:'EN',fr:'🚨 A\n\nB',thread_id:0,home:'en',html:true,photo_file_id:null,log_slot:'x_post',log_text:'A',claimed_at:null}]};
dr();await send(cb('pd:no:9'));ok('annuler : refus memorise',rest.some(r=>r[1]==='daily_news_log'&&r[2].slot==='refused'&&r[2].summary==='A')&&/annulé/.test(last('sendMessage').text),[rest,tg]);
await send(cb('pd:no:9'));ok('deja traite',/au bout de 14 jours/.test(last('sendMessage').text),tg);
await send(msg('/commandes'));ok('/commandes < 4096',last('sendMessage').text.length<4096&&/\/trend/.test(last('sendMessage').text),last('sendMessage')?.text.length);console.log('  longueur',last('sendMessage').text.length);
ok('/commandes : /postauto remplace les six',/\/postauto — /.test(last('sendMessage').text)&&!/^\/(f1|motogp|worldroost|frenchcoop|crypto|x) —/m.test(last('sendMessage').text),last('sendMessage').text);
ok('/commandes : /fun, actus avec ou sans image',/\/fun — /.test(last('sendMessage').text)&&/avec ou sans image : photo, vidéo ou GIF, puis les réseaux et le sujet Telegram/.test(last('sendMessage').text),0);
await send(msg('/horaires'));ok('/horaires',!/post fun/i.test(last('sendMessage').text)&&/Chaque nuit, entre 3h et 4h30/.test(last('sendMessage').text)&&last('sendMessage').text.length<4096,tg);
fin()
