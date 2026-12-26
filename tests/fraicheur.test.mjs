// Fraicheur des actus et anti-repetition.
import { abc, call, env, fin, gem, iso, ko, load, ok, quiet, reset, st, w } from './outils/actus.mjs'
globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms,ms>20000?ms:5),...a);
const day=n=>new Date(Date.now()-n*864e5).toLocaleDateString('sv-SE',{timeZone:'Europe/Paris'});
const ev=(n,h,d,x='Facts of '+h+'.')=>'EVENT '+n+': '+h+(d===null?'':'\nDATE: '+day(d))+'\n'+x;
const art=(title,d)=>'<html><head><title>'+title+'</title><meta property="article:published_time" content="'+new Date(Date.now()-d*864e5).toISOString()+'"></head></html>';
const newsOf=p=>{const h=p.match(/EVENT \d+: ([^\n]+)/)?.[1]||'Untitled';return 'THEME: T\nHEAD: '+h+'\nSUMMARY: More about '+h+'.'};
const f0=globalThis.fetch;let src=[];globalThis.fetch=async(u,o={})=>{const b=typeof o.body==='string'?JSON.parse(o.body):null;if(b?.tools&&!b.contents[0].parts[0].text.includes('5 different news media')){const r=await f0(u,o),j=await r.json();j.candidates[0].groundingMetadata.groundingChunks=src.map(x=>({web:{uri:x,title:new URL(x).hostname}}));return Response.json(j)}return f0(u,o)};
const go=async(fn,body,o)=>{src=Object.keys(o.pages||{});reset({pages:{},news:newsOf,...o});delete w.saved;const h=await load(fn);const [r,s]=await quiet(()=>call(h,body));return{r,s,txt:JSON.stringify([r,s])}};
const N=async(o,carry)=>go('daily-world',{kind:'wr_eco',dryRun:true,...(carry?{carry}:{})},o);
const P={'https://a.example/x':art('Harvest festival parade opens Lisbon museum doors',0.2)};
let x=await N({search:()=>[ev(1,'ECB raises key rates again',8),ev(2,'Harvest festival parade opens Lisbon museum doors',0)].join('\n\n'),pages:P});
ok('vieil evenement ecarte sans IA, suivant retenu, UNE recherche',x.r.ok&&/Harvest/.test(x.r.en)&&x.r.trace.some(t=>t.startsWith('PAS DU JOUR ('+day(8)+'): ECB'))&&w.prompts.filter(p=>/OUTPUT FORMAT/.test(p)).length===1&&!/ECB/.test(w.judges[0]),[x,w.prompts.length]);
ok('consigne : 4 evenements, dates, jamais la semaine passee',/give 4 DIFFERENT events/.test(w.prompts[0])&&w.prompts[0].includes('between '+day(1)+' and '+day(0))&&/smaller story of today/.test(w.prompts[0]),w.prompts[0]);
x=await N({search:()=>[ev(1,'Harvest festival parade opens Lisbon museum doors',1)].join(''),pages:P});ok('hier : accepte',x.r.ok,x);
x=await N({search:(p,n)=>n===1?ev(1,'Harvest festival parade opens Lisbon museum doors',2):'NONE'});ok('avant-hier : refuse',!x.r.ok&&x.r.trace.some(t=>/PAS DU JOUR/.test(t)),x);
x=await N({search:(p,n)=>n===1?ev(1,'Undated old fine for TikTok company',null):'NONE',judge:()=>'OLD'});ok('sans date : l IA tranche OLD',!x.r.ok&&x.r.trace.some(t=>t==='PAS DU JOUR: Undated old fine for TikTok company')&&/OLD = the newest fact/.test(w.judges[0]),x);
// deja publie puis suivant
x=await N({log:[{slot:'morning',summary:'Sberbank launches Bitcoin trading',created_at:iso(4)}],search:()=>[ev(1,'Sberbank introduces Bitcoin trading',0),ev(2,'Harvest festival parade opens Lisbon museum doors',0)].join('\n'),judge:()=>'A REPEAT 1\nB NEW',pages:P});
ok('deja publie : suivant de la meme recherche',x.r.ok&&/Harvest/.test(x.r.en)&&w.prompts.filter(p=>/OUTPUT FORMAT/.test(p)).length===1&&w.judges.length===1,[x,w.prompts.length]);
// suite
x=await N({log:[{slot:'wr_eco',summary:'Festival — Lisbon museum announces harvest parade',created_at:iso(30)}],search:()=>ev(1,'Harvest festival parade opens Lisbon museum doors',0),judge:()=>'A UPDATE 1',pages:P,news:p=>{w.np=p;return newsOf(p)}});
ok('suite : publiee, et le titre doit dire ce qui est nouveau',x.r.ok&&/Readers already know this: "Festival — Lisbon museum announces/.test(w.np)&&x.r.trace.some(t=>/^SUITE DE \(\d\d\/\d\d Festival/.test(t)),[x,w.np]);
// article perime : suivant sans recherche
const Q={'https://b.example/old':art('Giant bridge collapses near Porto river valley',6),'https://b.example/x':art('Harvest festival parade opens Lisbon museum doors',0.2)};
x=await N({search:()=>[ev(1,'Giant bridge collapses near Porto river valley',0),ev(2,'Harvest festival parade opens Lisbon museum doors',0)].join('\n'),pages:Q});
ok('date mentie : l article de 6 jours trahit, suivant pris',x.r.ok&&/Harvest/.test(x.r.en)&&x.r.trace.some(t=>/^PERIME: Giant/.test(t))&&w.prompts.filter(p=>/OUTPUT FORMAT/.test(p)).length===1,[x,w.prompts.length]);
const Q3={'https://c.example/old':art('Giant bridge collapses near Porto river valley killing dozens tonight',3)};
x=await N({search:(p,n)=>n===1?ev(1,'Giant bridge collapses near Porto river valley',0):'NONE',pages:Q3});ok('article de 3 jours : perime (5 jours avant)',!x.r.ok&&x.r.trace.some(t=>/^PERIME/.test(t)),x);
const Q4={'https://d.example/old':art('Giant bridge collapses near Porto river valley',6),'https://d.example/new':art('Porto valley bridge weather tonight',0.1)};
x=await N({search:(p,n)=>n===1?ev(1,'Giant bridge collapses near Porto river valley',0):'NONE',pages:Q4});ok('un article recent qui cite en passant ne rajeunit pas',!x.r.ok&&x.r.trace.some(t=>/^PERIME/.test(t)),x);
// a sec : on s'arrete
x=await go('daily-world',{kind:'wr_eco',carry:{retry:3,dry:4,rejected:['Z']}},{search:()=>ev(1,'Very old thing',9)});
ok('5 recherches a sec : creneau saute, pas de relais',w.relay.length===0&&w.prompts.length===1&&/rien de frais/.test(x.txt),[x,w.relay,w.prompts.length]);
x=await go('daily-world',{kind:'wr_eco'},{search:()=>ev(1,'Very old thing',9)});
ok('a sec : compteur transmis au relais',(w.relay.length===1&&w.relay[0][1].body.carry.dry>=1&&w.relay[0][1].body.carry.rejected.length>=1)||/rien de frais/.test(x.txt),[w.relay,x]);
// reprise d'un relais avec un seul evenement
x=await N({search:()=>'NONE',pages:P},{retry:1,found:{text:ev(2,'Harvest festival parade opens Lisbon museum doors',0),sources:[{uri:'https://a.example/x',title:'a.example'}],model:'m',trace:['m OK']}});ok('relais : evenement repris sans recherche',x.r.ok&&!w.prompts.some(p=>/OUTPUT FORMAT/.test(p)),[x,w.prompts.length]);
// courses : 2 jours, sport du bon evenement
x=await go('breaking-news',{category:'f1',auto:true},{search:()=>[ev(1,'Harvest festival parade opens Lisbon museum doors',4),ev(2,'Ferrari signs a new race engineer',3)].join('\n')});ok('F1 : 3 jours acceptes, 4 refuses',/Ferrari/.test(w.saved?.log_text||''),[x,w.saved]);
x=await go('breaking-news',{category:'x',auto:true},{trends:true,search:()=>'TREND: Clint Eastwood\nFans pay tribute to the actor since 2024-01-01.',news:()=>'THEME: T\nHEAD: Clint tribute\nSUMMARY: S.'});ok('/x tendance : un seul sujet, sans limite de date',!!w.saved&&/Report ONE single/.test(w.prompts[0])&&!/FRESHNESS/.test(w.prompts[0])&&!/OLD =/.test(w.judges[0])&&/Clint/.test(JSON.stringify(w.saved)),[x,w.saved,w.prompts[0]]);
// lecture
const {readEvents,judge,parisDay}=await import('./.build/nm.mjs').then(m=>m.news);
const R=readEvents('Here are the events:\n\n**EVENT 1:** 28 killed in Kinshasa\n**DATE:** 2026-12-25\n- fact\n\n* EVENT 2 - "Truce" holds\nDATE: 2026-12-24\nfact');
ok('lecture : gras, puces, chiffres, guillemets',R.length===2&&R[0].head==='28 killed in Kinshasa'&&R[0].date==='2026-12-25'&&R[1].head==='"Truce" holds'&&R[1].date==='2026-12-24',R);
const C=readEvents('EVENT 1: Oman tanker hit [1.19]\nDATE: 2026-12-24\n13 sailors [1.18, 1.19].');ok('renvois aux sources retires',C[0].head==='Oman tanker hit'&&/13 sailors\.$/.test(C[0].text),C);
const V=readEvents('First event: on December 25th, floods hit Kinshasa.');ok('reponse vocale : un seul evenement',V.length===1&&V[0].date===''&&/floods/.test(V[0].text),V);
reset({judge:()=>'- **A**: REPEAT 1\n- **B**: UPDATE #2\nC. NEW\nD VAGUE'});const J=await judge(['a','b','c','d'].map(h=>({head:h,date:'',text:h})),['01/01 un','02/01 deux'],1);
ok('verdicts : formats varies',J[0].dup==='01/01 un'&&J[1].known==='02/01 deux'&&!J[1].dup&&!J[2].dup&&J[3].vague,J);
ok('jour de Paris',/^\d{4}-\d\d-\d\d$/.test(parisDay())&&parisDay(1)<parisDay(),parisDay());
fin()
