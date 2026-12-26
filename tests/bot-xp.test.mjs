// /xp : X gratuit ou payant.
import { bg, cb, db, fin, fn, H, last, msg, O, ok, rest, send, tg } from './outils/bot.mjs'
const f0=globalThis.fetch;let paid=false,plan='Premium',sv=[];globalThis.fetch=async(u,o={})=>{u=String(u);if(u.includes('rpc/social_account'))return Response.json({token:'t',id:'XID',org:'O',name:'coq',paid});if(u.includes('save_social')){sv.push(JSON.parse(o.body).p_account);return new Response(null,{status:204})}if(u.includes('api.buffer.com'))return Response.json({data:{channel:{metadata:{subscriptionType:plan}}}});return f0(u,o)};
plan='None';await send(msg('/xp'));ok('/xp : gratuit + boutons',/X gratuit/.test(last('sendMessage')?.text)&&last('sendMessage').reply_markup.inline_keyboard.flat().length===2,tg);
await send(msg('/xp',42));ok('/xp par un autre : rien',!/Buffer/.test(JSON.stringify(tg)),tg);plan='Premium';
await send(cb('xp',42));await Promise.all(bg);ok('bouton par un autre : rien',!sv.length&&!last('editMessageText'),[sv,tg]);
await send(cb('xp'));await Promise.all(bg);ok('revérifier : payant',sv[0]?.paid===true&&/X payant/.test(last('editMessageText')?.text),[sv,tg]);
await send(cb('xp:1'));await Promise.all(bg);ok('ancien bouton : marche encore',/X payant/.test(last('editMessageText')?.text),tg);
await send(msg('/post'));ok('/post gratuit : 480',/de 480 caractères/.test(last('sendMessage')?.text),tg);paid=true;await send(msg('/post'));ok('/post payant : 4096',/de 4096 caractères/.test(last('sendMessage')?.text),tg);
await send(msg('/xfranc'));ok('/xfranc intact',!/version de X/.test(JSON.stringify(tg)),tg);
await send(msg('/commandes'));let c=last('sendMessage').text;ok('/commandes '+c.length,/\/xp — Vérifier si ton X/.test(c)&&c.replace(/<[^>]+>/g,'').length<4096,c.length);await send(msg('/horaires'));ok('/horaires',/\/xp/.test(last('sendMessage').text));
fin()
