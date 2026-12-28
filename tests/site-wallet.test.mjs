// Verification de portefeuille du site web : lecture seule, quota protege, panne jamais lue comme « pas holder ».
let ko=0;const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,900))}
const st=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms||0,3),...a)
let H,calls=[],sol=[1500],down=false;globalThis.Deno={env:{get:k=>k==='FRANC_TON_MASTER'?'EQmaster':''},serve:f=>{H=f}};console.error=()=>{}
globalThis.fetch=async(u,i={})=>{u=String(u);calls.push(u)
 if(down)return new Response('trop',{status:429})
 if(u.includes('solana'))return Response.json({result:{value:sol.map(n=>({account:{data:{parsed:{info:{tokenAmount:{uiAmount:n}}}}}}))}})
 if(u.includes('toncenter'))return Response.json({jetton_wallets:[{balance:'2000000000',jetton:{decimals:9}}]})
 return new Response('',{status:404})}
await import('./.build/site-wallet.mjs')
const go=async(address,ip='1.1.1.1',method='POST')=>{const r=await H(new Request('http://x',{method,headers:{'x-forwarded-for':ip},...(method==='POST'?{body:typeof address==='string'?JSON.stringify({address}):'pas du json'}:{})}));return{s:r.status,cors:r.headers.get('access-control-allow-origin'),...(await r.json().catch(()=>({})))}}
const S='AacckLUizxHFpSGdcN9ppEfv2UCbdqZspEhHeR8Gpump',N=i=>'1'.repeat(33)+'ABCDEFGHJKLMNPQRSTUVWXYZ'[i],TON='UQ'+'a'.repeat(46)
let r=await go(S);ok('solana holder',r.s===200&&r.ok&&r.chain==='solana'&&r.hasFranc&&r.balance===1500&&r.cors==='*',r)
calls=[];r=await go(S);ok('deuxieme demande : memoire, aucun appel',r.hasFranc&&calls.length===0,[r,calls])
r=await go(TON);ok('ton holder',r.chain==='ton'&&r.hasFranc&&r.balance===2,r)
sol=[];r=await go(N(0));ok('sans $FRANC',r.ok&&r.hasFranc===false&&r.balance===0,r)
for(const bad of ['','0xabc','<script>',S+'!!',null]){r=await go(bad);ok('adresse refusee : '+bad,r.s===400&&!r.ok,r)}
r=await go('',undefined,'GET');ok('GET refuse',r.s===405,r)
down=true;r=await go(N(1),'2.2.2.2');ok('panne : 503, pas « pas holder »',r.s===503&&r.hasFranc===undefined,r)
down=false;sol=[5];r=await go(N(1),'2.2.2.2');ok('retour du reseau : non memorise comme zero',r.hasFranc===true,r)
let last;for(let i=2;i<14;i++)last=await go(N(i),'3.3.3.3');ok('11e demande de la minute : 429',last.s===429,last)
r=await go(N(15),'4.4.4.4');ok('les autres visiteurs ne sont pas bloques',r.s===200,r)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
