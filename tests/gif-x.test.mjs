// GIF : le vrai .gif pour X, une video ailleurs.
import { fitsX } from './.build/gif.mjs'
import { gif } from './outils/gif.mjs'
let ko=0;const ok=(n,c,...v)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,...(c?[]:v.map(z=>JSON.stringify(z))))}
for(const [size,w] of [[[600,450,51],false],[[200,150,2],true],[[600,450,47],true]])ok('GIF accepte par X '+size,fitsX(gif(...size))===w)
let h;globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'http://db':'secret'},serve:f=>{h=f}};console.error=()=>{};console.log2=console.log
let up,posts,mode,tgf
globalThis.fetch=async(u,i={})=>{u=String(u);const b=typeof i.body==='string'&&i.body[0]==='{'?JSON.parse(i.body):i.body
 if(u.includes('social_account'))return Response.json({token:'t',id:'XID',org:'O',name:'x',tt:{id:'TT'},yt:{id:'YT'}})
 if(u.includes('uploads.buffer')){up.push(b.url.match(/threads\/([^?]+)\?f=([^&]+)/).slice(1).join(' ')+' '+b.metadata.filename);return mode==='nogif'&&/gif/.test(b.url)?Response.json({error:{message:'bad'}}):Response.json({id:'A'+up.length})}
 if(u.includes('api.buffer')){const n=b.variables.input;posts.push([n.text,JSON.stringify(n.assets)]);if(mode==='refus'&&posts.length===1)return Response.json({data:{createPost:{message:'non'}}});if(mode==='lost'&&posts.length===1)throw Error('x');return Response.json({data:{createPost:{post:{id:'P'}}}})}
 if(u.includes('getFile')){tgf=b.file_id;return Response.json({ok:true,result:{file_path:'documents/x.gif'}})}
 if(u.includes('/file/bot'))return new Response('GIF89a',{headers:{'content-length':'6'}})
 return Response.json({})}
const B=await import('./.build/buffer-lib.mjs');const run=async(m,f,fn='publishX')=>{mode=m;up=[];posts=[];return B[fn]('Best gift ever',f)}
let r=await run('','animation:MP|GF');ok('X : vrai GIF',r.link==='buffer:P'&&up.join()==='animation.gif GF animation.gif'&&posts.length===1&&/image/.test(posts[0][1]),r,up,posts)
r=await run('nogif','animation:MP|GF');ok('GIF refuse a l envoi : video',r.link&&up[1]==='video.mp4 MP video.mp4'&&posts.length===1&&/video/.test(posts[0][1]),up,posts)
r=await run('refus','animation:MP|GF');ok('GIF refuse au post : video',r.link&&posts.length===2&&/video/.test(posts[1][1]),up,posts)
r=await run('lost','animation:MP|GF');ok('sans reponse : pas de doublon',posts.length===1,posts)
r=await run('','animation:MP');ok('sans .gif : video',up.join()==='video.mp4 MP video.mp4',up);r=await run('','video:V');ok('video',up.join()==='video.mp4 V video.mp4',up);r=await run('','PH');ok('photo',up.join()==='photo.jpg PH photo.jpg',up)
r=await run('','animation:MP|GF','publishYouTube');ok('YouTube : video',up.join()==='video.mp4 MP video.mp4',up);r=await run('','animation:MP|GF','publishTikTok');ok('TikTok : video',up.join()==='video.mp4 MP video.mp4',up)
const soc=await import('./.build/social.mjs');await import('./.build/threads.mjs');const get=async f=>{const l=await soc.photoLink(f);const q=await h(new Request(l));return [q.status,q.headers.get('content-type'),tgf,l.split('?')[0].split('/').pop()].join(' ')}
ok('lien gif',await get('gif:GF')==='200 image/gif GF animation.gif',await get('gif:GF'));ok('lien video',await get('animation:MP|GF')==='200 video/mp4 MP video.mp4',await get('animation:MP|GF'))
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
