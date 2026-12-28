// /setup : messages epingles.
import { bg, cb, db, fin, fn, H, last, msg, O, ok, rest, send, tg } from './outils/bot.mjs'
const moved=()=>tg.some(x=>/pin|delete/i.test(x[0])||x[0]==='sendMessage'&&x[1].chat_id<0)||rest.some(r=>r[1].startsWith('setup'));
await send(msg('/setup',42));ok('/setup par un autre : rien',!moved()&&!tg.some(x=>/épinglés/.test(x[1]?.text||'')),[tg,rest]);
await send(msg('/setup'));ok('/setup : le panneau, rien ne part',/Messages épinglés/.test(last('sendMessage')?.text)&&last('sendMessage').reply_markup.inline_keyboard.flat().length===8&&!moved(),[tg,rest]);
const grp=msg('/setup@FrancisLeCoqBot');grp.message.chat={id:-1003842240104,type:'supergroup'};await send(grp);ok('/setup dans le groupe : message efface, panneau en prive',tg.some(x=>x[0]==='deleteMessage')&&String(last('sendMessage').chat_id)===String(O)&&/Quel sujet/.test(last('sendMessage').text),tg);
await send(cb('su:new:games',42));ok('bouton par un autre : rien',!moved()&&!last('editMessageText'),tg);
await send(cb('su:new:games'));ok('republier Games',tg.some(x=>x[0]==='pinChatMessage')&&/Games : publié et épinglé/.test(last('editMessageText').text),tg);
for(const c of ['/setupwallet','/setupgames','/setupchickencoop','/setuphotwings','/setupcryptocoop','/setupworldroost','/setupfr','/setupmaj']){await send(msg(c));ok(c+' : supprimee',!moved()&&!last('sendMessage'),tg)}
let r=await H(new Request('http://x',{method:'POST',headers:{'x-cron-secret':'cs'},body:JSON.stringify({setups:'refresh'})}));let j=await r.json();ok('maj par le cron',Array.isArray(j)&&j.length===7,j);
r=await H(new Request('http://x',{method:'POST',headers:{'x-cron-secret':'faux'},body:JSON.stringify({setups:'refresh'})}));ok('mauvais code : refus',r.status===403,r.status);
await send(msg('/start',42));ok('/start sans mention du groupe',!JSON.stringify(tg).includes('Write in')&&JSON.stringify(tg).includes('Unlock every level'),tg);
await send(msg('/commandes'));ok('/commandes',/\/setup — /.test(last('sendMessage').text)&&!/\/setup\w/.test(last('sendMessage').text)&&last('sendMessage').text.length<4096,last('sendMessage')?.text.length);await send(msg('/horaires'));ok('/horaires',/60 jours/.test(last('sendMessage').text),0);
fin()
