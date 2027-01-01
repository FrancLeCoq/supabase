// Post X : la longueur est celle de « Nb de caractères » (/postauto), que X soit gratuit ou payant.
import { abc, call, env, fin, gem, iso, ko, load, ok, quiet, reset, st, w } from './outils/actus.mjs'
let bn=await load('breaking-news'),r,s;
let paid=false;const f0=globalThis.fetch;globalThis.fetch=async(u,o={})=>String(u).includes('rpc/social_account')?Response.json({token:'t',id:'X',org:'O',name:'c',paid}):f0(u,o);
const longX='ACCROCHE: Une grande nouvelle tombe ce matin pour les fans\nTEXTE: '+'Elle change beaucoup de choses pour tout le monde. '.repeat(6).trim();
for(const chars of [480,0]){paid=!chars;let n=0;reset({chars,search:()=>'Une nouvelle importante est tombée ce matin.',x:(p,k)=>{n++;w.last=p;return longX}});w.xp=[];
[r,s]=await quiet(()=>call(bn,{category:'x',subject:'Grande nouvelle'}));
if(chars)ok('480 : 379 caracteres gardes, un seul essai',n===1&&/\/480 caractères/.test(JSON.stringify(w.tg))&&/entre 265 et 395 caractères, espaces compris ; jusqu'à 445 seulement/.test(w.xp[0])&&/deux à quatre phrases/.test(w.xp[0])&&w.saved?.fr.length>300,[n,w.tg,w.xp?.[0],s]);
else ok('280 par defaut, meme avec X payant : trop long, nouvel essai',n>1&&/entre 195 et 235 caractères, espaces compris ; jusqu'à 245 seulement/.test(w.xp[0])&&/une ou deux phrases/.test(w.xp[0])&&!/\/480/.test(JSON.stringify(w.tg)),[n,w.xp?.[0],s])}
// Boutons de l'apercu : ni « Copier » ni « Publier sur X ».
const kb=w.tg.findLast(t=>t[0]==='sendMessage')[1].reply_markup.inline_keyboard;
ok('apercu : boutons',kb.flat().map(b=>b.text).join()==='🖼️ Publier avec image,📝 Publier sans image,❌ Annuler',kb)
fin()
