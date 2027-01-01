// YouTube : envoi automatique d'abord ; refuse par Buffer gratuit, un rappel part sur le telephone du owner, et le bilan le dit.
import { bg, calls, cb, clear, db, F, fin, msg, net, ok, sansCopie, tg, vid, vide } from './outils/complet.mjs'

let prog; Deno.serve = (h) => { prog = h }; await import('./.build/post-prog.mjs')
const AUTO = 'Automatic publishing to YouTube is not available on the Free plan right now. Use notification scheduling (Notify Me) instead, or upgrade your plan.'
const f0 = globalThis.fetch, J = (o, s = 200) => Response.json(o, { status: s }); let auto = AUTO, remind = '', states = {}
globalThis.fetch = async (u, o = {}) => {
  u = String(u); if (!u.includes('api.buffer.com')) return f0(u, o)
  const b = JSON.parse(o.body), i = b.variables.input; net.push(['POST', u, b])
  if (!i) return J({ data: Object.fromEntries(Object.entries(b.variables).map(([k, id]) => [k, states[id]])) })
  const why = i.schedulingType === 'notification' ? remind : i.channelId === 'Y' || i.metadata?.youtube ? auto : ''
  return J({ data: { createPost: why ? { __typename: 'InvalidInputError', message: why } : { __typename: 'PostActionSuccess', post: { id: 'P' } } } })
}
const call = async (fn, body) => { vide(); const n = calls.length; await fn(new Request('http://x', { method: 'POST', headers: { 'x-cron-secret': 'cs' }, body: JSON.stringify(body) })); for (let i = 0; i < bg.length; i++) await bg[i]; return calls.slice(n).find((c) => c[0] === 'post_result')?.[1].p_result }
const sent = () => net.filter((c) => c[1].includes('api.buffer.com')).map((c) => c[2].variables.input)
const go = async (mask) => { clear(); sansCopie(); await msg(vid(9, { caption: '/post Mon coq danse\nLa suite' })); await cb('prgo:' + db.publish_drafts[0].id + ':' + mask); return calls.filter((c) => c[0] === 'call_fn').map((c) => c[1].p_body).find((b) => b.to === 'youtube') }
const bilan = async (results) => { tg.length = 0; await call(prog, { report: { title: 'Post', excerpt: '', telegram: null, nets: Object.keys(results), results, created_at: new Date().toISOString() } }); return tg.filter((t) => t[0] === 'sendMessage').at(-1)?.[1].text || '' }

// -- Refus de l'abonnement gratuit : le meme envoi repart en rappel
let r = await call(F.buffer, await go(64))
ok('automatique d\'abord, puis un rappel', sent().map((i) => i.schedulingType).join() === 'automatic,notification' && r.link === 'buffer:P' && r.remind === true && !r.ai, sent(), r)
ok('meme video, meme titre, memes reglages', JSON.stringify(sent()[0].metadata) === JSON.stringify(sent()[1].metadata) && sent()[1].metadata.youtube.title === 'Mon coq danse' && JSON.stringify(sent()[0].assets) === JSON.stringify(sent()[1].assets) && sent()[1].mode === 'shareNow' && /La suite/.test(sent()[1].text), sent())
r = await call(F.buffer, await go(64 | 128)); ok('video faite par IA : a cocher a la main', r.remind === true && r.ai === 'hand' && !sent()[1].metadata.youtube.isAiGenerated, r, sent())

// -- Bilan : ni publie, ni en echec
states = { P: { status: 'sending' }, T: { status: 'sent', externalLink: 'https://tiktok/1' } }
let t = await bilan({ TikTok: { link: 'buffer:T' }, YouTube: { link: 'buffer:P', remind: true } }); ok('a finir sur le telephone, sans compter comme publie', /🔔 YouTube : à finir sur ton téléphone/.test(t) && /\n1\/2 publiés, 1 à finir$/.test(t) && !/mention IA/.test(t), t)
t = await bilan({ YouTube: { link: 'buffer:P', remind: true, ai: 'hand' } }); ok('rappelle la mention IA', /🔔 YouTube[^\n]*coche la mention IA dans YouTube/.test(t), t)
states = { P: { status: 'sent' } }; t = await bilan({ YouTube: { link: 'buffer:P', remind: true } }); ok('rappel parti n\'est pas video en ligne', /🔔 YouTube/.test(t) && /0\/1 publiés, 1 à finir/.test(t), t)
states = { P: { status: 'error', error: { message: 'No device' } } }; t = await bilan({ YouTube: { link: 'buffer:P', remind: true } }); ok('rappel en echec : dit', /❌ YouTube : No device/.test(t) && /0\/1 publiés$/.test(t), t)

// -- Autres cas
remind = 'No mobile device'; r = await call(F.buffer, await go(64)); ok('rappel refuse : la raison', /rappel refusé par Buffer \(No mobile device\)/.test(r.error) && !r.link, r); remind = ''
auto = 'Video is too long'; r = await call(F.buffer, await go(64)); ok('autre refus : pas de rappel', sent().length === 1 && /too long/.test(r.error), r, sent())
auto = ''; r = await call(F.buffer, await go(64 | 128)); ok('automatique rouvert : tout redevient normal', sent().length === 1 && r.link === 'buffer:P' && !r.remind && r.ai === 'ok' && sent()[0].metadata.youtube.isAiGenerated === true, r, sent())
fin()
