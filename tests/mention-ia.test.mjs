// « Vidéo faite par IA » : le bouton de /post et des posts programmes, la mention donnee a chaque reseau, le bilan.
import { bg, btn, calls, cb, clear, db, F, fin, last, msg, net, O, ok, said, sansCopie, tg, vid, vide } from './outils/complet.mjs'

let prog; Deno.serve = (h) => { prog = h }; await import('./.build/post-prog.mjs')
// Meta et Buffer, au plus pres : refus selon le champ, post Facebook pret ou non.
const f0 = globalThis.fetch, J = (o, s = 200) => Response.json(o, { status: s }); let refuse = '', postId = '', feed = [], edits = [], denied = false
globalThis.fetch = async (u, o = {}) => {
  u = String(u); const b = o.body instanceof URLSearchParams ? Object.fromEntries(o.body) : o.body
  if (u.includes('graph.facebook.com/v27.0/')) { edits.push([u.split('/v27.0/')[1], b.is_ai_generated]); return denied ? J({ error: { message: 'no' } }, 400) : J({ success: true }) }
  if (u.includes('fields=post_id')) return J(postId ? { id: '55', post_id: postId } : { id: '55' })
  if (u.includes('published_posts')) return J({ data: feed })
  if (u.includes('api.buffer.com') && refuse) { const i = JSON.parse(o.body).variables.input, m = i.metadata?.[refuse]; if (m?.isAiGenerated) { net.push(['POST', u, { variables: { input: i } }]); return J({ errors: [{ message: 'Field "isAiGenerated" is not defined by type' }] }) } }
  return f0(u, o)
}
const jobs = () => calls.filter((c) => c[0] === 'call_fn').map((c) => c[1])
const call = async (fn, body) => { vide(); edits = []; const n = calls.length; const r = await fn(new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': 'cs' }, body: JSON.stringify(body) })); for (let i = 0; i < bg.length; i++) await bg[i]; return { r, saved: calls.slice(n).find((c) => c[0] === 'post_result')?.[1].p_result } }
const row = () => btn().find((b) => /^🤖/.test(b.text)), edited = () => tg.filter((t) => t[0] === 'editMessageReplyMarkup').at(-1)?.[1].reply_markup.inline_keyboard.flat() || []
const D = () => db.publish_drafts[0], S = () => db.scheduled_posts[0]

// -- Le bouton
clear(); await msg(vid(9, { caption: '/post Mon coq danse' })); ok('/post video : la question d\'abord, sans reponse d\'office', /est-elle faite par IA/.test(said()) && btn().map((b) => b.callback_data).join() === ['prback:' + D().id + ':128', 'prback:' + D().id + ':0', 'prno:' + D().id].join(), btn())
const shown = () => { const e = tg.filter((t) => t[0] === 'editMessageText').at(-1)?.[1]; return { text: e?.text || '', b: e?.reply_markup.inline_keyboard.flat() || [] } }
await cb('prback:' + D().id + ':0'); ok('non : les reseaux, sans la mention', /Où veux-tu publier/.test(shown().text) && /NON/.test(shown().b[0].text) && !shown().b.some((b) => /^(🚀|🗓)/.test(b.text)), shown())
await cb('prback:' + D().id + ':128'); ok('oui : les reseaux, avec la mention, et rien a publier tant qu\'aucun n\'est coche', /Où veux-tu publier/.test(shown().text) && /OUI/.test(shown().b[0].text) && shown().b[0].callback_data === 'pr:' + D().id + ':0' && !shown().b.some((b) => /^(🚀|🗓)/.test(b.text)), shown())
await cb('pr:' + D().id + ':0'); ok('un appui : NON', /NON/.test(edited()[0]?.text) && edited()[0].callback_data === 'pr:' + D().id + ':128', edited())
await cb('pr:' + D().id + ':' + (128 | 8)); ok('cocher un reseau garde la mention', edited().filter((b) => /^pr(go|later)?:/.test(b.callback_data) && !/^🤖/.test(b.text)).every((b) => Number(b.callback_data.split(':')[2]) & 128), edited())
const every = Number(edited().find((b) => /Tout sélectionner/.test(b.text)).callback_data.split(':')[2]); ok('tout selectionner aussi, sans changer le sujet Telegram', every === (128 | 126), every)
clear(); await msg({ photo: [{ file_id: 'PH', file_size: 9 }], caption: '/post Une photo' }); ok('photo : pas de bouton', !row() && !/faite par IA/.test(said()), btn())
clear(); await msg({ text: '/post Bonjour' }); ok('texte seul : pas de bouton', !row(), btn())
clear(); await msg({ animation: { file_id: 'MP', mime_type: 'video/mp4', file_size: 9, duration: 4 }, caption: '/post Un GIF' }); ok('GIF : NON d\'office', /NON/.test(row()?.text), btn())

// -- L'envoi
const go = async (mask, kind = vid(9, { caption: '/post Mon $FRANC danse' })) => { clear(); sansCopie(); await msg(kind); await cb('prgo:' + D().id + ':' + mask); return jobs() }
let L = await go(127 | 128); ok('6 reseaux prevenus, Telegram dans le bon sujet', L.length === 6 && L.every((j) => j.p_body.ai === true), L.map((j) => j.p_body))
const by = (fn, to = '') => L.find((j) => j.p_fn === fn && (j.p_body.to || '') === to).p_body, input = () => net.find((c) => c[1].includes('api.buffer.com'))?.[2].variables.input
let r = await call(F.threads, by('threads')); ok('Threads', net.some((c) => c[1].endsWith('/threads') && c[2].is_made_with_ai === 'true') && !net.some((c) => c[1].endsWith('_publish') && c[2].is_made_with_ai) && r.saved.ai === 'ok', net, r.saved)
r = await call(F.buffer, by('buffer', 'instagram')); ok('Instagram', net.some((c) => c[1].endsWith('/media') && c[2].is_ai_generated === 'true' && c[2].media_type === 'REELS') && r.saved.ai === 'ok', net, r.saved)
r = await call(F.buffer, by('buffer')); ok('X', input()?.metadata?.twitter?.isAiGenerated === true && r.saved.ai === 'ok', input(), r.saved)
r = await call(F.buffer, by('buffer', 'tiktok')); ok('TikTok, avec la promotion du $FRANC', JSON.stringify(input()?.metadata) === '{"tiktok":{"isBrandOrganic":true,"isAiGenerated":true}}' && r.saved.ai === 'ok', input())
r = await call(F.buffer, by('buffer', 'youtube')); ok('YouTube, reglages gardes', input()?.metadata?.youtube?.isAiGenerated === true && input().metadata.youtube.type === 'short' && input().metadata.youtube.madeForKids === false, input())
postId = '777'; r = await call(F.facebook, by('facebook')); ok('Facebook : le post de la video est modifie', JSON.stringify(edits) === '[["1_777","true"]]' && r.saved.ai === 'ok' && r.saved.link.endsWith('/videos/55'), edits, r.saved)
postId = ''; feed = [{ id: '1_888', permalink_url: 'https://www.facebook.com/reel/55/', created_time: '' }]; r = await call(F.facebook, by('facebook')); ok('Facebook : retrouve par son lien', edits[0]?.[0] === '1_888' && r.saved.ai === 'ok', edits, r.saved)
feed = []; r = await call(F.facebook, by('facebook')); ok('Facebook : video pas encore traitee, a refaire au bilan', !edits.length && r.saved.ai === 'todo' && r.saved.link, r.saved)

// -- Un reseau refuse la mention : la video part quand meme, et le owner le sait
refuse = 'tiktok'; r = await call(F.buffer, by('buffer', 'tiktok')); ok('mention refusee : envoyee sans', net.filter((c) => c[1].includes('api.buffer.com')).length === 2 && r.saved.ai === 'hand' && r.saved.link === 'buffer:P', net, r.saved); refuse = ''
const bilan = async (results) => { tg.length = 0; await call(prog, { report: { title: 'Post', excerpt: '', telegram: null, nets: Object.keys(results), results, created_at: new Date().toISOString() } }); return tg.filter((t) => t[0] === 'sendMessage').at(-1)?.[1].text || '' }
postId = '1_777'; let t = await bilan({ Threads: { link: 'https://t/1', ai: 'ok' }, Facebook: { link: 'https://www.facebook.com/1/videos/55', ai: 'todo' }, Instagram: { link: 'https://i/1' } })
ok('bilan : Facebook rattrape, les autres dits', /Threads<\/a> · 🤖 mention IA/.test(t) && /Facebook<\/a> · 🤖 mention IA/.test(t) && /Instagram<\/a>(\n|$)/.test(t) && edits[0]?.[0] === '1_777' && /3\/3 publiés/.test(t), t, edits)
denied = true; t = await bilan({ Facebook: { link: 'https://www.facebook.com/1/videos/55', ai: 'todo' } }); ok('bilan : a mettre a la main', /Facebook<\/a> · ⚠️ mention IA à ajouter à la main/.test(t), t); denied = false

// -- Sans la mention, rien ne change
L = await go(127); ok('NON : aucun reseau prevenu', L.length === 6 && L.every((j) => !('ai' in j.p_body)), L.map((j) => j.p_body))
await call(F.buffer, by('buffer')); ok('NON : X comme avant', !input().metadata, input()); await call(F.facebook, by('facebook')); ok('NON : Facebook n\'est pas modifie', !edits.length, edits)
await call(F.threads, by('threads')); ok('NON : Threads comme avant', !net.some((c) => c[2]?.is_made_with_ai), net)
L = await go(126 | 128, { photo: [{ file_id: 'PH', file_size: 9 }], caption: '/post Une photo' }); ok('photo : jamais de mention', L.length && L.every((j) => !j.p_body.ai), L.map((j) => j.p_body))

// -- Posts programmes
clear(); sansCopie(); await msg(vid(9, { caption: '/post Bientôt 2027' })); await cb('prlater:' + D().id + ':' + (128 | 8)); await msg({ text: 'demain 9h' }); ok('programme avec la mention', S()?.places === 136 && /OUI/.test(row()?.text), S(), btn())
await cb('pl:ai:' + S().id); ok('un appui sous le post : NON', S().places === 8 && /NON/.test(edited()[0]?.text) && edited().some((b) => /Reprogrammer/.test(b.text)), S(), edited())
await cb('pl:ai:' + S().id); await cb('pl:list'); ok('puis OUI, visible dans la liste', S().places === 136 && /🎬🤖 Bientôt/.test(said()) && /<i>Facebook<\/i>/.test(said()), said())
await cb('pl:ai:' + S().id, 42); ok('un autre : rien', S().places === 136)
S().publish_at = new Date(Date.now() - 1000).toISOString(); calls.length = 0; await call(prog, { id: S().id }); ok('a l\'heure dite : Facebook seul, avec la mention', jobs().length === 1 && jobs()[0].p_fn === 'facebook' && jobs()[0].p_body.ai === true && !db.scheduled_posts.length, jobs())

// -- Videos deja en ligne
feed = [{ id: '1_9', message: 'x', permalink_url: 'https://www.facebook.com/reel/9/', created_time: '' }]; r = await call(F.facebook, { label: 'list' }); ok('posts recents', (await r.r.json())[0]?.id === '1_9')
r = await call(F.facebook, { label: '1_9' }); ok('mention ajoutee apres coup', (await r.r.json()).ok === true && JSON.stringify(edits) === '[["1_9","true"]]', edits)
fin()
