// X gratuit ou payant, dans /reseaux.
import { bg, cb, fin, last, msg, O, ok, send, tg } from './outils/bot.mjs'
const f0=globalThis.fetch;let paid=false,plan='Premium',sv=[];globalThis.fetch=async(u,o={})=>{u=String(u);if(u.includes('rpc/social_account'))return Response.json({token:'t',id:'XID',org:'O',name:'coq',paid});if(u.includes('save_social')){sv.push(JSON.parse(o.body).p_account);return new Response(null,{status:204})}if(u.includes('api.buffer.com'))return Response.json({data:{channel:{metadata:{subscriptionType:plan}}}});return f0(u,o)};
plan='None';await send(cb('ne:see:x'));ok('X : gratuit + boutons',/X gratuit/.test(last('editMessageText')?.text)&&last('editMessageText').reply_markup.inline_keyboard.flat().length===4,tg);
await send(cb('ne:see:x',42));ok('X par un autre : rien',!/Buffer/.test(JSON.stringify(tg)),tg);plan='Premium';
await send(cb('xp',42));await Promise.all(bg);ok('bouton par un autre : rien',!sv.length&&!last('editMessageText'),[sv,tg]);
await send(cb('xp'));await Promise.all(bg);ok('revérifier : payant',sv[0]?.paid===true&&/X payant/.test(last('editMessageText')?.text),[sv,tg]);
await send(cb('xp:1'));await Promise.all(bg);ok('ancien bouton : marche encore',/X payant/.test(last('editMessageText')?.text),tg);
await send(msg('/post'));ok('/post gratuit : 480',/de 480 caractères/.test(last('sendMessage')?.text),tg);paid=true;await send(msg('/post'));ok('/post payant : 4096',/de 4096 caractères/.test(last('sendMessage')?.text),tg);
fin()
