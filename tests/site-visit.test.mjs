// Compteur de visites du site : que des totaux, que des noms connus, jamais une adresse.
let ko=0;const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,600))}
let H,sent=[],down=false;globalThis.Deno={env:{get:k=>({SUPABASE_URL:'http://db',SUPABASE_SERVICE_ROLE_KEY:'cs'})[k]},serve:f=>{H=f}};console.error=()=>{}
globalThis.fetch=async(u,o)=>{sent.push([String(u),o.body]);return new Response(null,{status:down?500:204})}
await import('./.build/site-visit.mjs')
const S='https://franclecoq.github.io',go=async(v,h={},method='POST')=>{sent=[];const r=await H(new Request('http://x/',{method,headers:{origin:S,'user-agent':'Mozilla/5.0','x-forwarded-for':h.ip||'1.1.1.'+Math.floor(Math.random()*250),...h},body:method==='POST'?typeof v==='string'?v:JSON.stringify(v):undefined}));return[r.status,sent.map(x=>JSON.parse(x[1]).p_what.join(' ')).join(),r.headers.get('access-control-allow-origin')]}
let r=await go({page:'actu',langue:'fr',nouveau:true,de:'t.co'});ok('nouveau visiteur venu de X',r.join('|')==='204|vues page:actu visiteurs langue:fr de:x|'+S&&sent[0][0]==='http://db/rest/v1/rpc/audience_add',[r,sent])
r=await go({page:'jeux',langue:'en',jeu:'tamagotchi',de:'t.co'});ok('page suivante : une vue, pas un visiteur de plus',r[1]==='vues page:jeux jeu:tamagotchi',r)
r=await go({joue:'ormuz'});ok('partie lancee',r[1]==='joue:ormuz',r)
const de=async h=>(await go({page:'actu',nouveau:true,de:h}))[1].split('de:')[1]
ok('provenances',([await de('l.facebook.com'),await de('www.instagram.com'),await de('www.threads.com'),await de('web.telegram.org'),await de('org.telegram.messenger'),await de('www.google.co.uk'),await de(''),await de('exemple.com'),await de('faux-x.com')].join())==='facebook,instagram,threads,telegram,telegram,recherche,direct,autre,autre')
r=[await go({page:'<b>',jeu:'x'}),await go('pas du json'),await go({joue:'inconnu'}),await go({page:'actu',jeu:'inconnu'})];ok('noms inconnus : jamais comptes',r.map(x=>x[0]).join()==='400,400,400,204'&&r[3][1]==='vues page:actu',r)
r=[await go({page:'actu'},{origin:'https://autre.example'}),await go({page:'actu'},{'user-agent':'Googlebot/2.1'}),await go({page:'actu'},{'user-agent':'Mozilla/5.0 HeadlessChrome/140'}),await go('',{},'GET')];ok('autre site, robots, GET : refuses',r.map(x=>x[0]).join()==='403,403,403,405'&&r.every(x=>!x[1]),r)
let n=0;for(let i=0;i<60;i++)if((await go({page:'actu'},{ip:'9.9.9.9'}))[0]===204)n++;ok('un seul appareil ne peut pas gonfler les chiffres',n===40,n)
ok('aucune adresse transmise a la base',!JSON.stringify(sent).includes('9.9.9'),sent)
down=true;r=await go({page:'actu'});ok('base en panne : 503',r[0]===503,r)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
