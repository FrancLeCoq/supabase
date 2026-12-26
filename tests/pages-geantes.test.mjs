// Memoire : flux et pages geants. Lancer avec --expose-gc.
globalThis.Deno={env:{get:()=>'k'},serve(){}};let ko=0;const L=console.log,ok=(n,c,d)=>{if(!c)ko++;L((c?'ok  ':'KO  ')+n,d??'')};console.log=()=>{};console.warn=()=>{};
const id=n=>String((BigInt(Date.now()-3600000-1288834974657)<<22n)+BigInt(n));let served=0,n=0;
const big=(head,mb)=>new Response(new ReadableStream({i:0,pull(c){if(this.i===0){c.enqueue(new TextEncoder().encode(head));this.i++;return}if(this.i>mb*16){c.close();return}served+=65536;c.enqueue(new Uint8Array(65536).fill(97+this.i%20));this.i++}}));
globalThis.fetch=async u=>{u=String(u);if(/rss|feed|flux/.test(u))return big('<rss>'+Array.from({length:12},(_,k)=>'<item><title>Vidéo drôle '+k+'</title><link>https://site'+(n)+'.fr/'+k+'</link><pubDate>'+new Date(Date.now()-3600000).toUTCString()+'</pubDate><description>'+'texte '.repeat(60)+'</description></item>').join('')+(n++,''),17);
 if(u.includes('publish.x.com'))return Response.json({author_name:'A',author_url:'https://x.com/a',html:'<p>drole</p>'});return big('<a href="https://x.com/a/status/'+id(++n)+'">x</a>',6)};
const m=await import('./.build/trendslib.mjs');gc();const base=process.memoryUsage().heapUsed/1048576;let peak=0;const t=setInterval(()=>{const u=process.memoryUsage();peak=Math.max(peak,u.heapUsed/1048576)},5);
const r=await m.funPosts(new Set(),false);clearInterval(t);gc();const left=process.memoryUsage().heapUsed/1048576-base;
ok('110 pages geantes lues, posts trouves',r.articles===110&&r.posts.length===36,[r.articles,r.posts.length]);ok('presque rien ne reste en memoire',left<8,left.toFixed(1)+' Mo');ok('lecture arretee a 3 Mo par page',served/1048576<130*3.3,(served/1048576).toFixed(0)+' Mo lus');L('     pic du tas : '+peak.toFixed(0)+' Mo');
const e=await m.readText(new Response('é'.repeat(10)+'fin'));ok('petite page : intacte, accents compris',e==='é'.repeat(10)+'fin',e);ok('page vide',await m.readText(new Response(null))==='');
process.stdout.write((ko?'ECHECS '+ko:'TOUT OK')+'\n');process.exit(ko?1:0)
