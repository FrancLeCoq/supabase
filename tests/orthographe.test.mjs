// Relecture de l'orthographe : garde-fous et remplacement, avec un modele simule.
let answer='OK',calls=0,prompt='';globalThis.Deno={env:{get:k=>k==='GEMINI_API_KEY'?'k':'https://db.test'},serve(){}};
globalThis.fetch=async(u,o)=>{if(!String(u).includes('googleapis'))return new Response('[]');calls++;prompt=JSON.parse(o.body).contents[0].parts[0].text;if(answer===null)return new Response('x',{status:503});return new Response(JSON.stringify({candidates:[{content:{parts:[{text:answer}]}}]}))};
const {proofread,safeFix}=await import('./.build/ai.mjs');console.warn=()=>{};console.error=()=>{};const logs=[];const L=console.log;console.log=(...a)=>logs.push(a.join(' '));let ko=0;
const ok=(n,c,d)=>{if(!c)ko++;L((c?'ok  ':'KO  ')+n+(c?'':' '+JSON.stringify(d)))};
const good=[['pancrase','pancréas'],['a été prise','a été pris'],['Etat','État'],['les député','les députés'],['de de la','de la'],['goverment','government'],['Une enfants','Une enfant'],['ont été voler','ont été volés'],['Etats-Unis','États-Unis'],['a repris','ont repris'],['est arrivés','sont arrivés'],['ce sont réunis','se sont réunis'],['talks is','talks are']];
const bad=[['hausse','baisse'],['Rasonque','Rasonce'],['3 millions','3 million'],['$FRANC','$FRANCS'],['Villejuif','Villejuifs'],['l’accord','l\'accord'],['présumé','suspect'],['ne peut pas','peut'],['pas prévu','prévu'],['une attaque','un piratage massif'],['a','a'],['Macron','Macrons'],['mort','blessé'],['<b>','b'],['la hausse','la baisse'],['a gagné','a perdu'],['est mort','est fort']];
ok('fautes acceptees',good.every(g=>safeFix(...g)),good.filter(g=>!safeFix(...g)));ok('changements dangereux refuses',bad.every(g=>!safeFix(...g)),bad.filter(g=>safeFix(...g)));
const T=['France secures cancer drug','The state said it.','Un traitement du cancer du pancrase arrive','Le pancrase est touché, la la loi aussi. Macron salue la hausse.'];
answer='OK';ok('aucune faute : textes intacts',JSON.stringify(await proofread(T))===JSON.stringify(T)&&calls===1);
answer='TYPO 3: pancrase => pancréas\n**TYPO 4:** "pancrase" => "pancréas"\nTYPO 4: la la loi → la loi\nTYPO 4: hausse => baisse\nTYPO 4: Macron => Macrons\nTYPO 9: x => y\nTYPO 1: drug => drugs';
let r=await proofread(T);ok('mots corriges dans le bon texte seulement',r[2]==='Un traitement du cancer du pancréas arrive'&&r[3]==='Le pancréas est touché, la loi aussi. Macron salue la hausse.'&&r[1]===T[1],r);ok('chaque correction est notee',logs.filter(l=>/^orthographe : /.test(l)).length>=3,logs);
answer='TYPO 1: est => ait';r=await proofread(['Il est clair que est ce mot est court']);ok('mot court repete : pas touche',r[0]==='Il est clair que est ce mot est court',r);
answer='TYPO 1: art => arts';r=await proofread(['La partie est un art majeur']);ok('jamais au milieu d\'un autre mot',r[0]==='La partie est un arts majeur',r);
answer='TYPO 1: 3 millions de dossier => 3 millions de dossiers\nTYPO 1: de dossier => de dossiers';r=await proofread(['Vol de 3 millions de dossier & <b>fin</b>']);ok('chiffres intouchables, html garde',r[0]==='Vol de 3 millions de dossiers & <b>fin</b>',r);
answer=null;r=await proofread(T);ok('modele indisponible : textes tels quels',JSON.stringify(r)===JSON.stringify(T),r);
calls=0;r=await proofread(['','']);ok('rien a relire : aucun appel',calls===0&&r.length===2);
answer='Voici le texte corrigé : tout va bien.';r=await proofread(T);ok('reponse hors format : ignoree',JSON.stringify(r)===JSON.stringify(T),r);
ok('consigne : noms et jeux de mots proteges',/Names of people/.test(prompt)&&/stretched on purpose/.test(prompt));
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
