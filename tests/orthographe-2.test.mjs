// Relecture en plusieurs passes, elisions impossibles, petits mots, heures anglaises.
let queue=[],calls=0,prompts=[];globalThis.Deno={env:{get:k=>k==='GEMINI_API_KEY'?'k':'https://db.test'},serve(){}};
globalThis.fetch=async(u,o)=>{if(!String(u).includes('googleapis'))return new Response('[]');calls++;prompts.push(JSON.parse(o.body).contents[0].parts[0].text);const t=queue.length?queue.shift():'OK';return new Response(JSON.stringify({candidates:[{content:{parts:[{text:t}]}}]}))};
const {proofread,safeFix,translateNews,BROKEN}=await import('./.build/ai.mjs');console.warn=()=>{};const L=console.log;console.log=()=>{};let ko=0;
const ok=(n,c,d)=>{if(!c)ko++;L((c?'ok  ':'KO  ')+n+(c?'':' '+JSON.stringify(d)))};const run=async(t,...a)=>{queue=a;calls=0;prompts=[];return await proofread(t)};
const F="Ferrari suspend sa décision concernant son directeur d'équipe jusqu'le mois prochain.",G=F.replace("jusqu'le","jusqu'au");
let r=await run([F],"TYPO 1: jusqu'le mois => jusqu'au mois");ok('F1 : corrige du premier coup',r[0]===G&&calls===2,[r,calls]);
r=await run([F],"TYPO 1: jusqu'le => jusqu'à","TYPO 1: jusqu'à mois => jusqu'au mois");ok('F1 : reponse du 26/12 rattrapee a la 2e lecture',r[0]===G&&calls===3,[r,calls]);
r=await run([F],"TYPO 1: jusqu'le mois => pendant ce mois","TYPO 1: jusqu'le mois => jusqu'au mois");ok('proposition refusee : redemandee avec explication',r[0]===G&&/pendant ce mois/.test(prompts[1]),[r,prompts[1]?.slice(-500)]);
r=await run([F],"TYPO 1: jusqu'le mois => pendant ce mois","TYPO 1: jusqu'le mois => pendant ce mois","x");ok('refus repete : on arrete',r[0]===F&&calls===2,[r,calls]);
r=await run(['Un texte sain.']);ok('texte sain : une seule lecture',calls===1);
r=await run(['Le chat dort.'],...Array(9).fill(0).map((_,i)=>i%2?'TYPO 1: Les chat => Le chat':'TYPO 1: Le chat => Les chat'));ok('jamais plus de trois lectures',calls===3,calls);
r=await run(['privent des quartiers d\'eau alors que cessez-le-feu de Noël prend fin'],'TYPO 1: alors que cessez-le-feu => alors que le cessez-le-feu');ok('article oublie ajoute',/que le cessez-le-feu/.test(r[0]),r);
const good=[["jusqu'le mois","jusqu'au mois"],["à le ministre","au ministre"],["de le pays","du pays"],["la pays","le pays"],["que l'gouvernement","que le gouvernement"],["il a a dit","il a dit"],["the the man","the man"],["a old man","an old man"],["ses sont réunis","se sont réunis"],["les prix a baissé","les prix ont baissé"]];
ok('petits mots corriges',good.every(g=>safeFix(...g)),good.filter(g=>!safeFix(...g)));
const bad=[["n'est pas prévu","est prévu"],["ne sera pas","sera"],["il est tué","il a tué"],["is not dead","is dead"],["sans le vote","avec le vote"],["pour la loi","contre la loi"],["le chat dort","le chat dort pas"],["en forte hausse mardi","en forte baisse mardi"],["avant le procès","après le procès"],["le projet a","le projet a jamais"],["10 000 morts","1 000 morts"],["plus de morts","moins de morts"]];
ok('sens jamais change',bad.every(g=>!safeFix(...g)),bad.filter(g=>safeFix(...g)));
ok('elisions impossibles reperees',["jusqu'le","l'président","qu'les","d'la","Jusqu’le","n'peut"].every(x=>BROKEN.test('mot '+x+' mot')));
const fine="L'homme qu'il a vu n'est pas d'ici, aujourd'hui jusqu'à l'hôpital, l'Élysée, d'Horner, d'un, l'OTAN, s'y rendre, l'œuvre, don't, I'm, it's, the driver's seat, rock'n'roll, l'$ICNT, l'URSSAF, presqu'île, d'yeux";
ok('elisions justes laissees',!BROKEN.test(fine),fine.match(BROKEN));
const en={theme:'',head:'Prices fell by 31.4 percent on December 26, 2026.',summary:'They reached a low of 20 euros per megawatt-hour at 11 p.m. on the market.'};
queue=["HEAD: Les prix ont baissé de 31,4 pour cent le 26 décembre 2026.\nSUMMARY: Ils ont atteint un creux de 20 euros par mégawattheure à 23 heures sur le marché."];calls=0;let t=await translateNews(en);ok('11 p.m. -> 23 heures : un seul essai',calls===1&&/23 heures/.test(t.summary),[calls,t]);
queue=["HEAD: Les prix ont baissé de 31,4 pour cent jusqu'le 26 décembre 2026.\nSUMMARY: Ils ont atteint un creux de 20 euros par mégawattheure à 23 heures sur le marché.","HEAD: Les prix ont baissé de 31,4 pour cent le 26 décembre 2026.\nSUMMARY: Ils ont atteint un creux de 20 euros par mégawattheure à 23 heures sur le marché."];calls=0;prompts=[];t=await translateNews(en);ok('elision impossible : traduction refaite',calls===2&&!/jusqu'le/.test(t.head)&&/jusqu'le/.test(prompts[1]),[calls,t]);
queue=["HEAD: Les prix ont baissé le 26 décembre 2026.\nSUMMARY: Ils ont atteint un creux de 20 euros par mégawattheure à 23 heures sur le marché européen de gros."];calls=0;t=await translateNews(en);ok('vrai chiffre perdu : toujours repere',calls>1,calls);
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
