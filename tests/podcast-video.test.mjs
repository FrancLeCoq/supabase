// Video des podcasts : le son AAC, l'image H.264 et le fichier MP4, ecrits par nous. Avec ffmpeg sous la main, tout est relu et compare.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
let ko=0;const ok=(n,c,x)=>{if(!c)ko++;console.log(c?'ok ':'KO ',n,c?'':JSON.stringify(x)?.slice(0,600))}
const {mdct,toAac,CONFIG}=await import('./.build/pod-aac.mjs'),{film,mp4,BACK,TALL}=await import('./.build/pod-video.mjs')
{const z=Float64Array.from({length:2048},(_,i)=>Math.sin(i*i)),o=new Float64Array(1024);mdct(z,o);let e=0;for(const k of [0,1,7,511,512,1023]){let s=0;for(let n=0;n<2048;n++)s+=2*z[n]*Math.cos(2*Math.PI/2048*(n+512.5)*(k+.5));e=Math.max(e,Math.abs(s-o[k]))}ok('transformee exacte',e<1e-8,e)}
// Trois secondes : deux notes, du bruit, un silence.
const S=3,sound=Float32Array.from({length:24000*S},(_,i)=>i>60000?0:.3*Math.sin(i*.11)+.2*Math.sin(i*.43)+.1*Math.sin(i*i*.7)),a=toAac(sound),secret=toAac(new Float32Array(4000))
ok('son : un bloc toutes les 21 ms, a un debit raisonnable',a.frames.length===Math.ceil((24000*S*2+1024)/1024)&&a.frames.reduce((n,f)=>n+f.length,0)*8/S<200000&&secret.frames.every(f=>f.length<8),a.frames.length)
// Image : un degrade et du bruit en haut, un fond uni en bas.
const W=1088,img=new Uint8Array(W*W*4);for(let y=0;y<W;y++)for(let x=0;x<W;x++){const p=(y*W+x)*4,c=y<500?[x/5,y/3,(x*y)%256]:BACK;img[p]=c[0];img[p+1]=c[1];img[p+2]=c[2];img[p+3]=255}
const v=film(img,a.power,S),file=mp4(v,a.frames);ok('24 images par seconde, la premiere complete, les autres legeres',v.shots.length===24*S&&v.shots[0][4]===0x65&&v.shots.slice(1).every(s=>s[4]===0x41&&s.length<6000),v.shots.map(s=>s.length).slice(0,9))
const dv=new DataView(file.buffer),boxes=(from,to)=>{const l=[];for(let at=from;at<to;){const n=dv.getUint32(at);l.push([Buffer.from(file.slice(at+4,at+8)).toString(),at+8,at+n]);at+=n}return l},top=boxes(0,file.length)
ok('sommaire avant les donnees',top.map(b=>b[0]).join()==='ftyp,moov,mdat'&&top[2][2]===file.length,top)
const find=(path,[,f,t]=[0,0,file.length])=>path.split('/').reduce((l,name)=>l.flatMap(([,a,b])=>boxes(a,b)).filter(b=>b[0]===name),[[0,f,t]])
{const u=(b,i)=>dv.getUint32(b[1]+i*4),tracks=find('moov/trak'),read=tracks.map(t=>{const g=n=>boxes(t[1],t[2]).filter(b=>b[0]==='mdia').flatMap(b=>boxes(b[1],b[2])).filter(b=>b[0]==='minf').flatMap(b=>boxes(b[1],b[2])).filter(b=>b[0]==='stbl').flatMap(b=>boxes(b[1],b[2])).find(b=>b[0]===n)
 const size=g('stsz'),off=g('stco'),run=g('stsc'),out=[];let n=0;for(let c=0;c<u(off,1);c++){let per=0;for(let i=0;i<u(run,1);i++)if(u(run,2+i*3)<=c+1)per=u(run,3+i*3);let at=u(off,2+c);for(let k=0;k<per;k++,n++){out.push(file.slice(at,at+u(size,3+n)));at+=u(size,3+n)}}return out}),same=(x,y)=>x.length===y.length&&x.every((b,i)=>Buffer.compare(Buffer.from(b),Buffer.from(y[i]))===0)
 ok('chaque image et chaque bloc de son retrouves a leur adresse',same(read[0],v.shots)&&same(read[1],a.frames),read.map(r=>r.length));ok('son annonce : AAC, 48 kHz, une voie',CONFIG.join()==='17,136')}
if(spawnSync('ffmpeg',['-version']).status===0){const d=mkdtempSync(tmpdir()+'/video-'),run=(...x)=>spawnSync('ffmpeg',['-v','warning','-err_detect','explode','-xerror','-y',...x],{maxBuffer:1e9});writeFileSync(d+'/v.mp4',file)
 const r=run('-i',d+'/v.mp4','-map','0:v','-f','rawvideo','-pix_fmt','yuv420p',d+'/v.yuv','-map','0:a','-ar','24000','-f','f32le',d+'/a.f32');ok('relu sans une seule erreur',r.status===0&&!String(r.stderr).trim(),String(r.stderr).slice(0,300))
 const y=readFileSync(d+'/v.yuv'),size=1080*1080*1.5,at=(n,x,l)=>y[n*size+l*1080+x],luma=c=>16.5+.18259*c[0]+.61423*c[1]+.06201*c[2]|0;ok('72 images',y.length===size*72,y.length/size)
 let bad=0;for(const n of [0,40,71])for(let l=0;l<490;l+=7)for(let x=0;x<1080;x+=11)if(at(n,x,l)!==luma([x/5|0,l/3|0,(x*l)%256]))bad++;ok('le haut de l\'image ne bouge pas, au point pres',!bad,bad)
 const flat=luma(BACK);let high=[];for(const n of [0,20,71]){let h=0;for(let l=816;l<976;l++)if(at(n,540,l)!==flat||at(n,535,l)!==flat)h++;high.push(h)}ok('barres : montent avec le son, retombent au silence',high[1]>24&&high[2]<12,high);ok('avancement : vide au debut, plein a la fin',at(1,500,1000)!==at(71,500,1000)&&at(71,1010,1000)===at(71,100,1000),[at(1,500,1000),at(71,1010,1000)])
 const b=readFileSync(d+'/a.f32'),f=new Float32Array(b.buffer,b.byteOffset,b.length/4);let s=0,e=0;for(let i=2000;i<58000;i++){s+=sound[i]**2;e+=(sound[i]-f[i+512])**2}ok('son fidele',10*Math.log10(s/e)>18,10*Math.log10(s/e));
 // Version verticale, pour Instagram et TikTok : une seconde suffit.
 const H=1920,haut=new Uint8Array(W*H*4);for(let i=0;i<W*H;i++)haut.set([...((i/W|0)<1100?[i%W/5|0,(i/W|0)/8|0,90]:BACK),255],i*4);const t=film(haut,a.power,1,TALL);writeFileSync(d+'/t.mp4',mp4(t,a.frames.slice(0,48)));const q=run('-i',d+'/t.mp4','-map','0:v','-f','rawvideo','-pix_fmt','yuv420p',d+'/t.yuv'),z=q.status===0?readFileSync(d+'/t.yuv'):Buffer.alloc(0),zs=1080*H*1.5
 ok('verticale : 1080 x 1920, relue sans erreur',q.status===0&&!String(q.stderr).trim()&&z.length===zs*24,[String(q.stderr).slice(0,300),z.length/zs]);let barre=0;for(let l=TALL.top*16;l<(TALL.top+10)*16;l++)if(z[20*zs+l*1080+540]!==flat||z[20*zs+l*1080+535]!==flat)barre++;ok('verticale : les barres sont a leur place, le haut ne bouge pas',barre>24&&z[20*zs+600*1080+300]===luma([60,75,90]),[barre,z[20*zs+600*1080+300],luma([60,75,90])]);rmSync(d,{recursive:true})}
console.log(ko?ko+' ECHECS':'TOUT OK');process.exit(ko?1:0)
