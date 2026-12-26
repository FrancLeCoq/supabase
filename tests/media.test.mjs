// Photo, video, GIF recus par /post.
let ret,calls,caption,size;globalThis.Deno={env:{get:()=>'http://db'}};console.error=()=>{}
globalThis.fetch=async(u,i={})=>{u=String(u);const m=u.split('/').pop();
 if(m==='getFile')return Response.json(ret==='nofile'?{ok:false}:{ok:true,result:{file_path:'d/x'}});
 if(u.includes('/file/bot'))return new Response(globalThis.big||new Uint8Array(50));
 const f=i.body;caption=f.get('caption');size=(f.get('video')||f.get('animation')).size;calls.push(m+':'+[...f.keys()].join(',')+':'+(f.get('video')||f.get('animation')).name+':'+(f.get('video')||f.get('animation')).type);
 return Response.json(ret?{ok:true,result:ret}:{ok:false})}
const {readMedia}=await import('./.build/post.mjs');let ko=0
const t=async(n,msg,r,want,call)=>{ret=r;calls=[];const o=await readMedia('t',msg);const s=o.media||o.error||(o.heavy?'PAGE '+(o.heavy.gif?'gif ':'video ')+o.heavy.media+' '+o.heavy.why:'');const ok=(want instanceof RegExp?want.test(s):s===want)&&(call===undefined||(calls[0]||'')===call);if(!ok)ko++;console.log(ok?'ok ':'KO ',n,ok&&!o.error?'':s,ok?'':calls)}
const V='video/mp4',M=1048576,doc=(mime,name,mb=2)=>({document:{file_id:'D',mime_type:mime,file_name:name,file_size:mb*M}})
await t('MP4 en fichier avec son',doc(V,'a.mp4'),{video:{file_id:'N',mime_type:V}},'video:N','sendVideo:chat_id,video,caption:francis.mp4:video/mp4')
await t('MP4 en fichier sans son',doc(V,'a.mp4'),{animation:{file_id:'N',mime_type:V},document:{}},'animation:N')
await t('MP4 type inconnu',doc('application/octet-stream','ezgif-123.MP4'),{animation:{file_id:'N',mime_type:V}},'animation:N')
await t('MP4 illisible',doc(V,'a.mp4'),{document:{mime_type:V}},/pas à lire ce MP4 \(2,0 Mo\)/)
await t('MP4 25 Mo',doc(V,'a.mp4',25),null,/^PAGE video  Ta vidéo fait 25 Mo/,'');await t('MP4 55 Mo',doc(V,'a.mp4',55),null,/55 Mo, 50 Mo maximum/,'');await t('video 26 Mo',{video:{file_id:'B',mime_type:V,file_size:26*M,duration:3}},null,/^PAGE video video:B Ta vidéo fait 26 Mo/,'')
await t('MP4 normal muet (pas de renvoi)',{animation:{file_id:'A',mime_type:V,file_size:9},document:{file_id:'A',mime_type:V}},null,'animation:A','')
await t('video normale',{video:{file_id:'B',mime_type:V,file_size:9}},null,'video:B','')
await t('GIF converti',doc('image/gif','a.gif'),{animation:{file_id:'G',mime_type:V}},'animation:G','sendAnimation:chat_id,animation,caption:francis.gif:image/gif')
await t('GIF non converti (cas de 10h34)',doc('image/gif','a.gif',13.6),{document:{mime_type:'image/gif'}},/^PAGE gif  Telegram a refusé d'animer ton GIF de 13,6 Mo/)
await t('GIF 25 Mo',doc('image/gif','a.gif',25),null,/^PAGE gif  Ton GIF fait 25 Mo/)
await t('GIF nomme .mp4',doc('image/gif','a.mp4'),{animation:{file_id:'G',mime_type:V}},'animation:G')
await t('getFile muet',doc(V,'a.mp4'),'nofile',/Impossible de relire ce MP4/)
await t('webp',doc('image/webp','a.webp'),null,/WebP/); await t('mov',doc('video/quicktime','a.mov'),null,/pas en fichier/); await t('pdf',doc('application/pdf','a.pdf'),null,/pas en fichier/)
await t('photo',{photo:[{file_id:'p1'},{file_id:'p2'}]},null,'p2'); await t('texte',{text:'x'},null,'')
const { gif }=await import('./outils/gif.mjs'),t0=Date.now(),clock=Date.now;Date.now=()=>t0+(clock()-t0)/20   // l'allegement est limite a 1,1 s : une machine chargee ne doit pas faire echouer le test
globalThis.big=gif(600,450,51)
await t('GIF 14,8 Mo allege',doc('image/gif','a.gif',14.77),{animation:{file_id:'G',mime_type:V}},'animation:G');console.log(size<10*M&&/allégé de 14,8 Mo à \d,\d Mo/.test(caption)?'ok ':(ko++,'KO '),caption,size)
globalThis.big=gif(200,150,2);await t('petit GIF : original garde',doc('image/gif','a.gif',.05),{animation:{file_id:'G',mime_type:V}},'animation:G|D')
globalThis.big=gif(600,450,62);await t('GIF 19 Mo : trop pour X, video',doc('image/gif','a.gif',18.3),{animation:{file_id:'G',mime_type:V}},'animation:G')
globalThis.big=new Uint8Array(11*M);await t('GIF 11 Mo abime',doc('image/gif','a.gif',11),{document:{mime_type:'image/gif'}},/^PAGE gif  Ton GIF fait 11,0 Mo. Telegram n.anime pas/)
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
