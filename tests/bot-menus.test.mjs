// /f1 ... /x, /trend, boutons de publication, /commandes, /horaires.
import { bg, cb, db, fin, fn, H, last, msg, O, ok, rest, send, tg } from './outils/bot.mjs'
for(const [c,cat] of [['/f1','f1'],['/motogp','motogp'],['/worldroost','worldroost'],['/frenchcoop','frenchcoop'],['/crypto','crypto'],['/x','x']]){await send(msg(c));const m=last('sendMessage');const k=m?.reply_markup?.inline_keyboard?.[0];ok(c+' : 2 boutons',k?.length===2&&k[0].callback_data==='bn:auto:'+cat&&k[1].callback_data==='bn:man:'+cat&&!fn.length,[m,fn])}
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
dr();await send(cb('pd:x:9'));let q=rest.filter(r=>r[1]==='rpc/queue_social'||/queue|social_queue/.test(r[1]));ok('X seulement : pas de Telegram, un seul reseau',!last('sendMessage')&&rest.some(r=>r[1]==='post_reports'&&r[2].nets.join()==='X'&&r[2].telegram===null&&r[2].title==='Post X')&&rest.some(r=>r[1]==='daily_news_log'&&r[2].slot==='x_post')&&!db.publish_drafts.length,[rest,tg]);
dr();await send(cb('pd:atxt:9'));ok('partout : Telegram + 3 reseaux',rest.some(r=>r[1]==='post_reports'&&r[2].nets.join()==='Threads,X,Facebook'&&r[2].telegram)&&last('sendMessage')?.text==='EN',[rest,tg]);
dr();await send(cb('pd:no:9'));ok('annuler : refus memorise',rest.some(r=>r[1]==='daily_news_log'&&r[2].slot==='refused'&&r[2].summary==='A')&&/annulé/.test(last('sendMessage').text),[rest,tg]);
await send(cb('pd:x:9'));ok('deja traite',/au bout de 14 jours/.test(last('sendMessage').text),tg);
await send(msg('/commandes'));ok('/commandes < 4096',last('sendMessage').text.length<4096&&/\/trend/.test(last('sendMessage').text),last('sendMessage')?.text.length);console.log('  longueur',last('sendMessage').text.length);
ok('/commandes : /fun, /x avec media',/\/fun — /.test(last('sendMessage').text)&&/\/x — Post X, avec ou sans média/.test(last('sendMessage').text),0);
await send(msg('/horaires'));ok('/horaires',!/post fun/i.test(last('sendMessage').text)&&/Chaque nuit, entre 3h et 4h30/.test(last('sendMessage').text)&&last('sendMessage').text.length<4096,tg);
fin()
