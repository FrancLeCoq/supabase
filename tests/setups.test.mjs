// /setup : un seul message par sujet, textes a jour.
let ko=0;const ok=(n,c,...v)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,...(c?[]:v.map(z=>JSON.stringify(z).slice(0,600))))}
globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'http://db':'secret'}};console.error=()=>{}
let rows,calls,edit,sendOk,saveOk
globalThis.fetch=async(u,i={})=>{u=String(u);const m=i.method||'GET';const b=i.body?JSON.parse(i.body):null
 if(u.startsWith('http://db')){const q=new URL(u).searchParams;const th=Number((q.get('thread_id')||'').slice(3))
  if(m==='GET')return Response.json(rows.filter(r=>r.thread_id===th).sort((a,b)=>b.message_id-a.message_id).slice(0,1))
  if(m==='DELETE'){const keep=Number(q.get('message_id').slice(4));calls.push('DEL '+th+' sauf '+keep+' '+q.get('chat_id'));rows=rows.filter(r=>r.thread_id!==th||r.message_id===keep);return new Response(null,{status:204})}
  if(!saveOk)return new Response('x',{status:500});rows=rows.filter(r=>r.message_id!==b.message_id);rows.push(b);return new Response(null,{status:201})}
 const meth=u.split('/').pop();calls.push(meth+' '+(b.message_id||b.message_thread_id||'')+(b.reply_markup?' '+JSON.stringify(b.reply_markup).includes('slang'):''))
 if(meth==='sendMessage'){globalThis.last=b;return sendOk?Response.json({ok:true,result:{message_id:9000}}):Response.json({ok:false,error_code:400,description:'bad'},{status:400})}
 if(meth==='editMessageText'){globalThis.last=b;const e=edit(b.message_id);return Response.json(e?{ok:false,description:e}:{ok:true,result:{}},{status:e?400:200})}
 return Response.json({ok:true,result:true})}
const {SETUPS,postSetup,refreshSetups,isSetup,setupMenu,setupButton}=await import('./.build/setups.mjs')
const seed=()=>{rows=Object.values(SETUPS).map((s,i)=>({chat_id:1,message_id:100+i,thread_id:s.thread,en_kb:[[{text:'a',url:'u'}]],fr_kb:[[{text:'b',url:'u'}]]}));calls=[];edit=()=>'';sendOk=saveOk=true}
ok('boutons reconnus, rien d\'autre',isSetup('su:menu')&&isSetup('su:all')&&isSetup('su:pick:games')&&isSetup('su:new:french')&&!isSetup('su:new:')&&!isSetup('su:pick:a:b')&&!isSetup('setup'))
ok('sujets uniques',new Set(Object.values(SETUPS).map(s=>s.thread)).size===7)
for(const [k,s] of Object.entries(SETUPS))for(const l of ['en','fr']){const x=s[l],p=x.replace(/<[^>]+>/g,'');ok(k+' '+l+' '+p.length,p.length<4096&&(x.match(/<b>/g)||[]).length===(x.match(/<\/b>/g)||[]).length&&!/undefined/.test(x+JSON.stringify(s[l+'Kb']))&&s[l+'Kb'].flat().every(b=>b.text&&(b.url||b.callback_data))&&!/&(?!amp;)\w+;/.test(x),x)}
seed();rows.push({chat_id:1,message_id:50,thread_id:1490,en_kb:[]});let r=await postSetup('T',SETUPS.crypto)
ok('publie et remplace',/✅ Crypto Coop.*ancien/.test(r)&&rows.filter(x=>x.thread_id===1490).map(x=>x.message_id).join()==='9000'&&rows.length===7&&last.message_thread_id===1490&&calls.includes('unpinChatMessage 104')&&calls.includes('editMessageReplyMarkup 104 false'),r,calls,rows.length)
seed();r=await postSetup('T',SETUPS.coop);ok('General sans numero de sujet',!('message_thread_id' in last)&&/✅/.test(r))
seed();r=await postSetup('T',SETUPS.french);ok('French Coop en francais d abord',last.text.includes('actualité')&&JSON.stringify(last.reply_markup).includes('slangf:en'),last)
seed();sendOk=false;r=await postSetup('T',SETUPS.games);ok('refus Telegram : ancien garde',/❌/.test(r)&&rows.length===7&&!calls.some(c=>/unpin|DEL/.test(c)),r,calls)
seed();saveOk=false;r=await postSetup('T',SETUPS.games);ok('base en panne : ancien garde',/⚠️/.test(r)&&rows.length===7,r)
seed();edit=id=>id===101?'Bad Request: message to edit not found':id===102?'Bad Request: message is not modified: x':'';rows=rows.filter(x=>x.thread_id!==1488);r=await refreshSetups('T')
ok('maj sur place',r.length===7&&r.filter(x=>x.startsWith('✅')).length===5&&r.some(x=>/❌ Wallet : message introuvable, fais « Republier »/.test(x))&&r.some(x=>/➖ Hot Wings/.test(x))&&!calls.some(c=>/send|pin|DEL/.test(c)),r,calls)
ok('traductions a jour',rows.find(x=>x.thread_id===1300).en_text===SETUPS.games.en&&rows.find(x=>x.thread_id===405).en_text===undefined)
ok('site web : dernier bouton du General, sous $Franc, dans les deux langues',['en','fr'].every(l=>{const k=SETUPS.coop[l+'Kb'],[b,...rest]=k.at(-1);return !rest.length&&b.url==='https://franclecoq.github.io/'&&/Franc (on|sur) SOL/.test(k.at(-2)[0].text)&&/TON/.test(k.at(-2)[1].text)})&&SETUPS.coop.frKb.at(-1)[0].text==='🌐 Site web')
// -- Panneau
const kb=()=>last.reply_markup.inline_keyboard,press=(d)=>setupButton('T',d,{message_id:77})
seed();await setupMenu('T');ok('/setup : les sept sujets, puis tout mettre a jour',/Quel sujet/.test(last.text)&&kb().flat().map(b=>b.callback_data).join()===[...Object.keys(SETUPS).map(k=>'su:pick:'+k),'su:all'].join()&&String(last.chat_id)==='6593812300'&&!calls.some(c=>/pin|DEL/.test(c)),last)
ok('aucun bouton coupe sur telephone',kb().every(l=>l.length<3&&(l.length<2||l.every(b=>[...b.text.replace(/^\S+ /,'')].length<=14))),kb())
seed();await press('su:pick:games');ok('un sujet : deux choix, rien ne part encore',kb().flat().map(b=>b.callback_data).join()==='su:up:games,su:new:games,su:menu'&&!calls.some(c=>/send|pin|DEL/.test(c)),calls)
seed();await press('su:up:games');ok('mettre a jour : ce message seulement, sur place',/✅ Games/.test(last.text)&&!/Wallet/.test(last.text)&&calls.filter(c=>/^editMessageText 10\d/.test(c)).length===1&&!calls.some(c=>/send|pin|DEL/.test(c))&&kb()[0][0].callback_data==='su:menu',calls,last)
seed();await press('su:new:games');ok('republier : nouveau message epingle, ancien retire',/✅ Games : publié et épinglé, l'ancien est retiré/.test(last.text)&&calls.some(c=>/^sendMessage/.test(c))&&calls.some(c=>/^pinChatMessage 9000/.test(c)),calls,last)
seed();await press('su:all');ok('tout mettre a jour : sept lignes, rien de reposte',(last.text.match(/✅/g)||[]).length===7&&!calls.some(c=>/send|pin|DEL/.test(c)),calls,last)
seed();edit=()=>'Bad Request: message is not modified: x';await press('su:new:games');ok('double appui : rien n\'est publie',!calls.some(c=>/send|pin|DEL/.test(c)),calls)
seed();await press('su:new:constructor');ok('sujet inconnu : rien',!calls.length,calls)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
