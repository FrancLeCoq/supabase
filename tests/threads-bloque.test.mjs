// Threads bloque par Meta : message clair, une seule alerte, retour a la normale.
let ko=0;const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,900))}
const st=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>st(f,Math.min(ms||0,ms>14000?ms:3),...a)
let H,bg=[],acc,dms=[],mode='bloque',saves=0;globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'http://db':'cs'},serve:f=>{H=f}};globalThis.EdgeRuntime={waitUntil:p=>bg.push(p)};console.error=()=>{};const L=console.log
const err=m=>Response.json({error:{message:m,code:190}},{status:400})
globalThis.fetch=async(u,i={})=>{u=String(u);const b=typeof i.body==='string'?JSON.parse(i.body):null
 if(u.includes('api.telegram')){dms.push(b.text);return Response.json({ok:true,result:{message_id:1}})}
 if(u.includes('rpc/save_social_account')){acc=b.p_account;saves++;return Response.json(true)}
 if(u.includes('rpc/social_account'))return Response.json(acc)
 if(u.startsWith('http://db'))return Response.json([])
 if(u.includes('graph.threads')){if(mode==='bloque')return err('Error validating access token: You cannot access the app till you log in to www.threads.com and follow the instructions given.');if(mode==='mort')return err('Error validating access token: Session has expired');return Response.json({id:'9',status:'FINISHED',permalink:'https://t/9'})}
 return new Response('',{status:404})}
await import('./.build/threads.mjs')
const go=async b=>{bg=[];dms=[];console.log=()=>{};await H(new Request('http://x',{method:'POST',headers:{'x-cron-secret':'cs'},body:JSON.stringify(b)}));await Promise.all(bg);console.log=L}
acc={token:'t',id:'1',username:'u',renewed_at:new Date().toISOString()}
await go({text:'Actu'});ok('bloque : message clair',dms.length===1&&/threads\.com/.test(dms[0])&&!/jeton expiré/.test(dms[0])&&acc.blocked===true,[dms,acc])
await go({text:'Actu 2'});ok('actu suivante : silence',dms.length===0,dms)
await go({text:'Post',asked:true});ok('post demande : toujours prevenu',dms.length===1,dms)
mode='ok';saves=0;await go({text:'Actu 3'});ok('retour : publie et drapeau retire',dms.length===0&&acc.blocked===false&&acc.token==='t'&&saves===1,[dms,acc])
saves=0;await go({text:'Actu 4'});ok('ensuite : rien a enregistrer',saves===0,saves)
mode='mort';await go({text:'Actu 5'});ok('jeton vraiment mort : /reseaux',/jeton expiré, donne-m'en un nouveau avec \/reseaux/.test(dms[0]),dms)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
