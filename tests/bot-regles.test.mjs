// /rules et regles des jeux.
import { bg, cb, db, fin, fn, H, last, msg, O, ok, rest, send, tg } from './outils/bot.mjs'
for(const l of ['fr','en']){db.wallets=[{telegram_id:'42',lang:l}];const R=l==='fr'?/Bienvenue dans l'univers/:/Welcome to Francis/;
await send(msg('/rules',42));ok(l+' /rules',R.test(last('sendMessage')?.text)&&last('sendMessage').reply_markup.inline_keyboard.length===17,tg);
await send(cb('rules_menu',42));ok(l+' liste',R.test(last('editMessageText')?.text),tg);
await send(cb('rules_game_ormuz',42));let m=last('editMessageText');ok(l+' ormuz',(l==='fr'?/Réussiras-tu/:/10 lives at most/).test(m?.text)&&(l==='fr'?/Retour/:/Back/).test(m.reply_markup.inline_keyboard[1][0].text),tg);
await send(cb('rules_game_zzz',42));ok(l+' jeu inconnu : rien',!last('editMessageText'),tg);}
db.wallets=[{telegram_id:'42',lang:'fr'}];const c=cb('rules_game_sudoku',42);c.callback_query.message.chat={id:-100,type:'supergroup'};await send(c);ok('dans le groupe : anglais',/Back/.test(JSON.stringify(last('editMessageText')||'')),tg);
await send(msg('/setuptrump'));ok('/setuptrump : plus rien',!rest.some(r=>/setup/.test(r[1]))&&!tg.some(x=>x[0]==='pinChatMessage'),[tg,rest]);
fin()
