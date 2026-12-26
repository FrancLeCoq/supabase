// /setup : messages epingles.
import { bg, cb, db, fin, fn, H, last, msg, O, ok, rest, send, tg } from './outils/bot.mjs'
await send(msg('/setupmaj',42));ok('setupmaj par un autre : rien',!tg.some(x=>/edit|pin|delete/.test(x[0]))&&!rest.some(r=>r[1].startsWith('setup')),[tg,rest]);
await send(msg('/setupgames',42));ok('setup par un autre : rien',!tg.some(x=>/pin|delete/.test(x[0])),tg);
await send(msg('/setupmaj'));ok('setupmaj owner',/Messages épinglés/.test(last('sendMessage')?.text)&&rest.filter(r=>r[1]==='setup_i18n').length>=7,[tg,rest]);
await send(msg('/setupgames'));ok('setupgames owner',tg.some(x=>x[0]==='pinChatMessage')&&/Games : publié et épinglé/.test(last('sendMessage').text),tg);
let r=await H(new Request('http://x',{method:'POST',headers:{'x-cron-secret':'cs'},body:JSON.stringify({setups:'refresh'})}));let j=await r.json();ok('maj par le cron',Array.isArray(j)&&j.length===7,j);
r=await H(new Request('http://x',{method:'POST',headers:{'x-cron-secret':'faux'},body:JSON.stringify({setups:'refresh'})}));ok('mauvais code : refus',r.status===403,r.status);
await send(msg('/start',42));ok('/start sans mention du groupe',!JSON.stringify(tg).includes('Write in')&&JSON.stringify(tg).includes('Unlock every level'),tg);
await send(msg('/commandes'));ok('/commandes',/setupmaj/.test(last('sendMessage').text)&&last('sendMessage').text.length<4096,last('sendMessage')?.text.length);await send(msg('/horaires'));ok('/horaires',/60 jours/.test(last('sendMessage').text),0);
fin()
