// Fil de presse : classement, lecture, controle.
import { abc, call, env, fin, gem, iso, ko, load, ok, quiet, reset, st, w } from './outils/actus.mjs'
globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms,ms>20000?ms:5),...a);
const f0=globalThis.fetch;globalThis.fetch=async(u,o={})=>{const b=typeof o.body==='string'&&String(u).includes('googleapis')?JSON.parse(o.body):null,p=b?.contents[0].parts[0].text||'';
 if(String(u).includes('news_jobs')&&o.method==='POST')w.jobs.push(JSON.parse(o.body));
 if(p.startsWith('You are the news editor')){w.rank.push(p);const m=[...p.matchAll(/^(\d+) \| ([^|]+) \| [^|]+ \| (.+)$/gm)];return gem(w.ranking(m,p))}if(p.startsWith('You sort press headlines')){w.sorts=w.sorts||[];w.sorts.push(p);return gem(w.sort?w.sort(p):'')}const r=await f0(u,o);if(String(u).includes('.example'))Object.defineProperty(r,'url',{value:String(u)});return r};
const ago=h=>new Date(Date.now()-h*36e5);
const item=(t,l,h,d='')=>'<item><title><![CDATA['+t+']]></title><link>'+l+'</link><description>'+d+'</description><pubDate>'+ago(h).toUTCString()+'</pubDate></item>';
const rss=x=>'<rss><channel><title>S</title>'+x.join('')+'</channel></rss>';
const page=(t,h,p)=>'<html><head><title>'+t+'</title><meta property="article:published_time" content="'+ago(h).toISOString()+'"></head><body><nav><p>Menu menu menu menu menu menu menu menu menu menu menu menu menu</p></nav><article>'+p.map(x=>'<p>'+x+'</p>').join('')+'</article></body></html>';
const L='Finland summoned the Russian ambassador after a drone was shot down over its territory on Wednesday, officials said. '.repeat(5);
const FR='Helsinki a convoque ambassadeur russe apres engin volant abattu, probablement un missile, selon la ministre. '.repeat(5);
const BBC='https://feeds.bbci.co.uk/news/world/rss.xml',GU='https://www.theguardian.com/world/rss',F24='https://www.france24.com/en/rss',GN='https://abcnews.go.com/abcnews/internationalheadlines';
const PG={[BBC]:rss([item('Finland says object shot down was Russian missile','https://bbc.example/fin',3),item('Old story about a bridge','https://bbc.example/old',90),item('Kinshasa floods kill 115','https://bbc.example/kin',5)]),
 [GU]:rss([item('Finland summons Russian ambassador over missile','https://gu.example/fin',2),item('Opinion: the year in review','https://gu.example/op',2)]),
 [F24]:'<feed><entry><title>Helsinki convoque ambassadeur russe</title><link rel="alternate" href="https://f24.example/fin"/><published>'+ago(1).toISOString()+'</published><summary>Resume</summary></entry></feed>',
 [GN]:'<rss><item><title>Finland protests to Moscow</title><link>https://abc.example/fin</link><pubDate>'+ago(1).toUTCString()+'</pubDate><description>x</description></item></rss>',
 'https://bbc.example/fin':page('Finland says object shot down was Russian missile',3,[L,'Sign up to our newsletter to get the best stories in your inbox every day']),
 'https://gu.example/fin':page('Finland summons Russian ambassador over missile',2,[L]),'https://f24.example/fin':page('Finlande Helsinki convoque ambassadeur russe missile',1,[FR]),
 'https://bbc.example/kin':page('Kinshasa floods kill 115 people heavy rain',5,['Floods in Kinshasa killed at least 115 people after heavy rain, the governor said on Friday. '.repeat(6)])};
const nums=(m,re)=>m.filter(x=>re.test(x[3])).map(x=>x[1]).join(', ');
const RK=m=>'1. ['+nums(m,/Finland|Helsinki/)+'] Finland summons the Russian ambassador over a downed missile\n2. ['+nums(m,/Kinshasa/)+'] Floods in Kinshasa kill at least 115';
const newsOf=p=>'THEME: T\nHEAD: '+(p.match(/EVENT \d+: ([^\n]+)/)?.[1]||'Google story')+'\nSUMMARY: The Russian ambassador, missile, floods, Kinshasa, Finland.';
const go=async(fn,body,o={})=>{reset({pages:PG,sorts:[],sort:null,rank:[],jobs:[],np:[],ranking:RK,...o});w.news=(p,n)=>{w.np.push(p);return (o.news||newsOf)(p,n)};delete w.saved;const h=await load(fn);const [r,s]=await quiet(()=>call(h,body));return{r,s,txt:JSON.stringify([r,s])}};
const N=(o,carry)=>go('daily-world',{kind:'wr_midday',dryRun:true,...(carry?{carry}:{})},o);
const main=()=>w.prompts.filter(p=>/OUTPUT FORMAT/.test(p)).length;
let x=await N();
ok('presse : publie sans aucune recherche Google de sujet',x.r.ok&&/Finland summons/.test(x.r.en)&&main()===0,[x,w.prompts.length]);
ok('trace : flux, medias comptes (page fermee comprise), articles lus',/^presse: 4\/23 flux, \d+ titres \(rien de recent : aljazeera/.test(x.r.trace[0])&&x.r.trace.some(t=>/^\[impact 5, 4 medias, 3 lus\] Finland/.test(t)),x.r.trace);
ok('titres : vieux ecartes, medias et heures presents, media nomme',!/Old story/.test(w.rank[0])&&/\| abc\.example \|[^|]+\| Finland protests to Moscow$/m.test(w.rank[0])&&/bbc\.example \| \d\d-\d\d \d\d:\d\d \|/.test(w.rank[0]),w.rank[0]);
ok('redaction : texte des articles, sans pub ni menu, regles presse',/shot down over its territory/.test(w.np[0])&&/Helsinki a convoque/.test(w.np[0])&&!/newsletter|Menu menu/.test(w.np[0])&&/write in your own words/.test(w.np[0])&&!/Kinshasa/.test(w.np[0]),w.np[0]);
ok('controle : seuls les articles de cet evenement sont verifies',x.r.trace.some(t=>/^bbc\.example: score/.test(t))&&x.r.trace.filter(t=>/^(bbc|gu|f24)\.example: score/.test(t)).length===3,x.r.trace);
x=await N({log:[{slot:'fr_eu',summary:'Finland protest over missile',created_at:iso(4)}],judge:(p,n)=>'A REPEAT 1\nB NEW'});
ok('deja publie : evenement suivant de la presse, sans Google',x.r.ok&&/Kinshasa/.test(x.r.en)&&main()===0&&/ALREADY PUBLISHED[\s\S]*Finland protest/.test(w.rank[0]),x);
x=await N({ranking:m=>'1. ['+nums(m,/Finland|Helsinki/)+'] IMPACT 4: Finland summons the ambassador\n2. ['+nums(m,/Kinshasa/)+'] IMPACT 8: Floods in Kinshasa kill 115'});ok('importance avant nombre de medias',x.r.ok&&/Kinshasa/.test(x.r.en),x.r);
x=await N({ranking:m=>'1. ['+nums(m,/Kinshasa/)+'] IMPACT 2: Curiosity',search:()=>'NONE'});ok('importance trop faible : jamais publiee, Google prend la suite',!x.r.ok&&main()>=1&&!/Curiosity/.test(w.prompts[0]),x.r);
// deuxieme lecture : numeros faux et affaires melangees
{const find=(p,l,re)=>{const b=p.split('--- '+l+': ')[1].split('---')[0];return [...b.matchAll(/^(\d+) \| [^|]+ \| (.+)$/gm)].filter(m=>re.test(m[2])).map(m=>m[1]).join(', ')};
 const bad=m=>'1. ['+nums(m,/Opinion|Kinshasa/)+'] IMPACT 8: Finland summons the Russian ambassador over a missile\n2. ['+nums(m,/Finland|Kinshasa/)+'] IMPACT 6: Floods in Kinshasa and Finland protest';
 x=await N({ranking:bad,sort:p=>'A ['+find(p,'A',/Finland|Helsinki/)+']: Finland summons the Russian ambassador after a missile\n**B** ['+find(p,'B',/Kinshasa/)+']: Floods in Kinshasa kill at least 115 people'});
 ok('numeros faux : les bons titres sont retrouves, 4 medias, une seule relecture',x.r.ok&&/Finland summons/.test(x.r.en)&&w.sorts.length===1&&x.r.trace.some(t=>/^\[impact 8, 4 medias, 3 lus\] Finland summons/.test(t))&&x.r.trace.some(t=>/^\[impact 6, 1 medias, 1 lus\] Floods in Kinshasa kill at least 115/.test(t)),[x.r,w.sorts]);
 x=await N({ranking:bad,sort:p=>'A []: <the event>\nB ['+find(p,'B',/Kinshasa/)+']: Floods in Kinshasa kill at least 115 people'});ok('sujet sans aucun bon titre : ecarte et note, le suivant passe',x.r.ok&&/Kinshasa/.test(x.r.en)&&x.r.trace.some(t=>/^sans article : Finland/.test(t))&&main()===0,x.r);
 x=await N({sort:()=>'Sorry, I cannot.'});ok('relecture illisible : premiere lecture gardee',x.r.ok&&/Finland summons/.test(x.r.en),x.r);
 x=await N({ranking:bad,sort:()=>'A []\nB []',search:()=>'NONE'});ok('aucun titre bien range : Google prend la suite',!x.r.ok&&main()>=1,x.r);}
// fait divers local ou devenu national
{const five=['https://bbc.example','https://gu.example','https://f24.example','https://abc.example','https://sky.example'],feeds=[BBC,GU,F24,GN,'https://feeds.skynews.com/feeds/rss/world.xml'];
 const TR='A mother and her child were hit by two trains near the station of Bernay on Friday evening, police said. '.repeat(6),FI='Hackers stole the files of nearly three million traffic fines from the official payment site, the ministry said. '.repeat(6);
 const mk=n=>({...Object.fromEntries(feeds.map((f,i)=>[f,rss([...(i<n?[item('Mother and child hit by train in Bernay',five[i]+'/train',1)]:[]),...(i<2?[item('Three million fines stolen from official site',five[i]+'/fine',8)]:[]),item('Filler story number '+i,five[i]+'/x'+i,3)])])),...Object.fromEntries(five.flatMap((d,i)=>[[d+'/train',page('Mother and child hit by train in Bernay',1,[TR])],[d+'/fine',page('Three million fines stolen from official site',8,[FI])]]))});
 const rk=(tag,i=6)=>m=>'1. ['+nums(m,/Bernay/)+'] IMPACT '+i+tag+': Mother and child hit by a train in Bernay\n2. ['+nums(m,/fines/)+'] IMPACT 6: Three million traffic fines stolen';
 const nw=p=>'THEME: T\nHEAD: '+(/EVENT \d+: Mother/.test(p)?'Mother and child hit by trains in Bernay\nSUMMARY: The mother and her child were hit near the Bernay station, police said.':'Three million traffic fines stolen from official payment site\nSUMMARY: Hackers stole the files from the official payment site, the ministry said.');
 x=await N({pages:mk(2),ranking:rk(' LOCAL'),news:nw});ok('fait divers local : apres le sujet national, meme note egale',x.r.ok&&/traffic fines/.test(x.r.en)&&x.r.trace.some(t=>/2 lus, fait divers local\] Mother and child/.test(t)),x.r);
 x=await N({pages:mk(2),ranking:rk(''),news:nw});ok('sujet national (sans marque) : le classement est garde',/Bernay/.test(x.r.en),x.r);
 x=await N({pages:mk(5),ranking:rk(' LOCAL',3),news:nw});ok('fait divers repris par tous les medias : devenu national, il passe devant',/Bernay/.test(x.r.en)&&x.r.trace.some(t=>/^\[impact 6, 5 medias, \d lus, fait divers devenu national\]/.test(t)),x.r);
 x=await N({pages:mk(4),ranking:rk(' LOCAL',3),news:nw});ok('fait divers sans importance : ecarte',/fines/.test(x.r.en)&&!x.r.trace.some(t=>/\] Mother/.test(t))&&x.r.trace.some(t=>/^ecarte \(impact 3, 4 medias, fait divers local\) : Mother/.test(t)),x.r);
 x=await N({pages:mk(2),ranking:rk(' LOCAL'),news:nw,judge:()=>'A NEW\nB NEW',log:[]});ok('la consigne parle des sujets devenus nationaux',/Add LOCAL after the mark/.test(w.rank[0])&&/IMPACT 3 LOCAL/.test(w.rank[0]),w.rank[0]);
 x=await go('racing',{action:'daily_news'},{pages:{},ranking:()=>'NONE',search:()=>'NONE'});ok('courses : pas de marque LOCAL',!/LOCAL/.test(w.rank.join('')),w.rank);}
x=await N({ranking:()=>'NONE',search:()=>'EVENT 1: Google story\nDATE: '+ago(1).toLocaleDateString('sv-SE',{timeZone:'Europe/Paris'})+'\nFacts'});
ok('presse muette : recherche Google',main()>=1&&x.r.trace.some(t=>/^presse: /.test(t)),x);
x=await N({pages:{...PG,'https://bbc.example/fin':403,'https://gu.example/fin':403,'https://f24.example/fin':403,'https://bbc.example/kin':403},search:()=>'NONE'});
ok('articles fermes : les sujets deviennent des pistes pour Google',main()>=1&&/Search them first[^\n]*\n- Finland summons[^\n]*\n- Floods in Kinshasa/.test(w.prompts[0]),[x,w.prompts[0]]);
x=await N({pages:{},search:()=>'NONE'});ok('flux en panne : pas de classement, recherche normale',w.rank.length===0&&main()>=1,x);
x=await N({judge:()=>'REPEAT 1',log:[{slot:'fr_eu',summary:'Everything known',created_at:iso(4)}],search:()=>'NONE'});ok('tout deja publie : Google, avec les refus',main()>=1&&/REJECTED[\s\S]*Finland summons[\s\S]*Floods in Kinshasa/.test(w.prompts[0]),[x,w.prompts[0]]);
// article sans date affichee : celle du flux suffit, pas de recherche Google
{const nd=(u,p)=>[u,PG[u].replace(/<meta property="article:published_time"[^>]*>/,'<meta property="og:image" content="https://img.example/a.jpg">')];x=await N({pages:{...PG,...Object.fromEntries(['https://bbc.example/fin','https://gu.example/fin','https://f24.example/fin'].map(u=>nd(u)))}});ok('sans date sur la page : date du flux, aucune recherche',x.r.ok&&x.r.trace.some(t=>/^bbc\.example: score \d+, 20\d\d-\d\d-\d\d, photo/.test(t))&&!x.r.trace.includes('2e recherche')&&w.prompts.length===0,[x.r.trace,w.prompts.length])}
// controle final
x=await N();ok('controle : une fois, sur les articles et les deux langues, sans le titre du classement',w.checks.length===1&&/shot down over its territory/.test(w.checks[0])&&/Un grand événement/.test(w.checks[0])&&!/EVENT 1/.test(w.checks[0]),w.checks);
x=await N({check:(p,n)=>n===1?'WRONG: "confirms" = probable seulement':'OK'});ok('controle : erreur corrigee puis publiee',x.r.ok&&/Finland/.test(x.r.en)&&w.checks.length===2&&w.np.length===3&&/too vague/.test(w.np[1])&&/refused by the fact-checker[\s\S]*probable seulement/.test(w.np[2])&&!/too vague/.test(w.np[2])&&x.r.trace.some(t=>/^CORRIGE: "confirms"/.test(t)),[x.r,w.np]);
x=await N({check:(p,n)=>n<=2?'**WRONG:** "x" = y':'OK'});ok('controle : erreur qui reste, evenement suivant',x.r.ok&&/Kinshasa/.test(x.r.en)&&main()===0&&x.r.trace.some(t=>/^CONTRAIRE AUX ARTICLES/.test(t)),x.r);
x=await N({news:(p,n)=>'THEME: T\nHEAD: Finland summons the Russian ambassador over 99 missiles\nSUMMARY: Missile, Finland.'});ok('controle : chiffre absent des articles signale',/check them first: 99/.test(w.checks[0]),w.checks[0]);
x=await go('daily-world',{kind:'wr_midday'},{check:()=>''});ok('controle impossible : rien de publie, reprise dans une minute avec les articles',w.posted.length===0&&w.relay.some(([f,b])=>f==='retry-later'&&JSON.stringify(b).includes('presse')),[x,w.relay]);
x=await go('breaking-news',{category:'worldroost',auto:true},{check:()=>''});ok('a la demande : apercu qui le dit',/contrôle indisponible/.test(JSON.stringify(w.tg)),w.tg);
x=await N({check:()=>'MINOR: "x" = y'});ok('controle : une maladresse ne bloque pas',x.r.ok&&w.checks.length===1&&/Finland/.test(x.r.en),x.r);
x=await go('breaking-news',{category:'worldroost',auto:true},{check:()=>'WRONG: "x" = y'});ok('a la demande : apercu avec le doute',/À relire avant de publier/.test(JSON.stringify(w.tg))&&w.saved,[x,w.tg]);
// relais : la presse n'est lue qu'une fois
x=await N({search:()=>'NONE'},{retry:1,leads:[]});ok('relance : presse pas relue',w.rank.length===0&&main()>=1,x);
x=await go('daily-world',{kind:'wr_midday'});ok('en vrai : info enregistree avant redaction, avec ses sources',w.jobs.length===1&&w.jobs[0].carry.found.model==='presse'&&w.jobs[0].carry.found.sources[0].head&&w.posted.length===1,[w.jobs,x]);
const F=w.jobs[0].carry.found;x=await N({},{retry:0,job:5,found:F});ok('reprise du cron : sans relire la presse',x.r.ok&&w.rank.length===0&&main()===0&&/Finland/.test(x.r.en),x);
// courses et commandes
const MC='https://www.motorsport.com/rss/motogp/news/',MF='https://www.motorsport.com/rss/f1/news/';
const RP={[MC]:rss(['Trackhouse signs Gonzalez for MotoGP 2027','Marquez retires from racing','a b c d e','f g','h i','j k'].map((t,i)=>item(t,'https://ms.example/motogp/'+i,30+i))),[MF]:rss([item('Red Bull names new boss','https://ms.example/f1/1',20),item('Another','https://ms.example/f1/2',80)]),'https://ms.example/motogp/0':page('Trackhouse signs Gonzalez MotoGP grid',30,['Trackhouse has signed Manu Gonzalez to complete the 2027 grid, the team announced on Thursday. '.repeat(6)])};
const rn=(m)=>'1. ['+nums(m,/Trackhouse/)+'] Trackhouse signs Manu Gonzalez for 2027';
const nr=()=>'THEME: T\nHEAD: Trackhouse signs Gonzalez\nSUMMARY: MotoGP grid complete.';
x=await go('racing',{action:'daily_news'},{pages:RP,ranking:rn,news:nr});ok('14h20 : bon sport, sans Google',w.posted.length===1&&w.posted[0].slot==='racing_gp_news'&&main()===0&&/events older than 3 day/.test(w.rank[0]),[x,w.posted,w.rank.length]);
x=await go('breaking-news',{category:'motogp',auto:true},{pages:RP,ranking:rn,news:nr});ok('/motogp auto : par la presse',/Trackhouse/.test(w.saved?.log_text||'')&&main()===0,[x,w.saved]);
x=await go('breaking-news',{category:'x',auto:true},{pages:{},trends:true,search:()=>'TREND: Clint Eastwood\nFans.'});ok('/x tendance : pas de presse',w.rank.length===0,x);
const {articleText,readRanking}=await import('./.build/press.mjs');
ok('texte : donnees structurees',articleText('<script type="application/ld+json">{"articleBody":"'+'Il a dit \\"oui\\" \\u00e0 tous. '.repeat(30)+'"}</script>').startsWith('Il a dit "oui" à tous.'),articleText('x'));
ok('classement : formats varies',JSON.stringify(readRanking('1. [12, 40] A thing\n**2.** [3] **IMPACT 8:** **B** thing\n3) [7,8]: Impact 10/10 - C\nblah [9]'))===JSON.stringify([{ids:[12,40],impact:5,local:false,head:'A thing'},{ids:[3],impact:8,local:false,head:'B thing'},{ids:[7,8],impact:10,local:false,head:'C'}]),readRanking('**2.** [3] **B** thing'));
{const g=readRanking('1. [1] IMPACT 6 LOCAL: Fire in Lyon\n2. [2] IMPACT 4 (LOCAL): Trial\n3. [3] IMPACT 7: Local elections postponed\n4. [4] **IMPACT 5** **LOCAL**: Theft');ok('marque LOCAL : lue sans confondre un titre',JSON.stringify(g.map(e=>[e.impact,e.local,e.head]))===JSON.stringify([[6,true,'Fire in Lyon'],[4,true,'Trial'],[7,false,'Local elections postponed'],[5,true,'Theft']]),g)}
fin()
