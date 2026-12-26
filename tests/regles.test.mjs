// Regles des jeux : francais et anglais en accord.
import {GAMES,RULES_MENU_TEXT,gameRules,buildRulesMenuKeyboard} from './.build/menus.mjs';import {RULES_FR,RULES_MENU_FR} from './.build/rules-fr.mjs'
let ko=0;const ok=(n,c,v)=>{if(!c){ko++;console.log('KO ',n,JSON.stringify(v)?.slice(0,900))}}
const em=s=>(s.match(/\p{Extended_Pictographic}/gu)||[]).join('');const nums=s=>(s.replace(/<[^>]+>/g,'').match(/\d+(?:[ ,\u202f]\d{3})*/g)||[]).map(x=>x.replace(/\D/g,'')).sort().join(' ')
ok('cles',GAMES.map(g=>g.key).sort().join()===Object.keys(RULES_FR).sort().join(),[GAMES.map(g=>g.key),Object.keys(RULES_FR)])
const cmp=(k,en,fr)=>{const a=en.split('\n'),b=fr.split('\n');ok(k+' nb lignes',a.length===b.length,[a.length,b.length]);a.forEach((l,i)=>{const f=b[i]||'';if(em(l)!==em(f))ok(k+' emoji',0,[l,f]);if(nums(l)!==nums(f))console.log('?? '+k+'\n   EN '+l+'\n   FR '+f)})
 ok(k+' balises',(fr.match(/<b>/g)||[]).length===(fr.match(/<\/b>/g)||[]).length&&(fr.match(/<i>/g)||[]).length===(fr.match(/<\/i>/g)||[]).length&&!/&|undefined/.test(fr.replace(/&amp;/g,'')),0);ok(k+' longueur',fr.replace(/<[^>]+>/g,'').length<4000,fr.length)}
for(const g of GAMES){cmp(g.key,g.rules,RULES_FR[g.key].rules);const f=gameRules(g,true),e=gameRules(g,false);ok(g.key+' boutons',f.reply_markup.inline_keyboard[0][0].url===g.url&&/Jouer/.test(f.reply_markup.inline_keyboard[0][0].text)&&/Retour/.test(f.reply_markup.inline_keyboard[1][0].text)&&e.text===g.rules&&/Back/.test(e.reply_markup.inline_keyboard[1][0].text),f)}
cmp('menu',RULES_MENU_TEXT,RULES_MENU_FR);const z=gameRules({key:'neuf',playLabel:'P',url:'u',rules:'R'},true);ok('jeu sans FR',z.text==='R',z)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
