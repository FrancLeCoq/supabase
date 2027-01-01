// ================================================================
//  _shared/report.ts — publication demandee par le owner, puis UN SEUL bilan,
//  5 minutes apres (table post_reports, cron post-reports -> post-prog).
// ================================================================
import { esc, stripTags } from './ai.ts'
import { postStates } from './buffer.ts'
import { labelPage } from './facebook.ts'
import { db, OWNER_ID, tg } from './publish.ts'
import { type Ai, hasInstagram, loadAccount, type Network, queuePost, saveResult } from './social.ts'
import { share } from './uploads.ts'

export interface Report { id?: number; title: string; excerpt: string; telegram: { name: string; link: string } | null; nets: string[]; results: Record<string, { link?: string; error?: string; ai?: Ai; remind?: boolean }>; created_at: string }
// Remplace les boutons d'un message une fois l'envoi parti.
export const SENT = { text: '🚀 C\'est parti, bilan dans 5 min', callback_data: 'noop' }

const NETS: [string, Network, string][] = [['Threads', 'threads', ''], ['X', 'buffer', ''], ['Facebook', 'facebook', ''], ['Instagram', 'buffer', 'instagram'], ['TikTok', 'buffer', 'tiktok'], ['YouTube', 'buffer', 'youtube']]

// Envoie tout de suite sur les reseaux de only, en francais (x : texte propre a X). Sans only (breaking news) :
// tous, sauf TikTok et YouTube, reserves aux videos envoyees par le owner. ai : video faite par IA, a signaler a chaque reseau.
export async function publishEverywhere(token: string, o: { title: string; telegram: Report['telegram']; fr: string; fileId: string; only?: string[]; ai?: boolean }): Promise<void> {
  const nets = NETS.filter(([n]) => o.only ? o.only.includes(n) : n === 'Instagram' ? !!o.fileId : n !== 'TikTok' && n !== 'YouTube')
  const line = stripTags(o.fr).trim().split('\n')[0]
  const report: Report = { title: o.title, telegram: o.telegram, nets: nets.map((n) => n[0]), results: {}, created_at: new Date().toISOString(), excerpt: line.length > 70 ? line.slice(0, 70).replace(/\s+\S*$/, '') + '…' : line }
  if (!nets.length) { await sendReport(token, report); return }   // Telegram seul : rien a attendre
  const ready = await Promise.all(nets.map(async ([name, fn]) => {
    const acc = await loadAccount(fn), ok = name === 'Instagram' ? await hasInstagram() : !!acc && (name !== 'TikTok' || !!acc.tt) && (name !== 'YouTube' || !!acc.yt)
    if (!ok) report.results[name] = { error: 'pas encore relié' }
    return ok
  }))
  const media = ready.filter(Boolean).length > 1 ? await share(token, o.fileId) : o.fileId
  const res = await db('post_reports', { method: 'POST', body: JSON.stringify(report) }, 'return=representation')
  const id = Number(res ? (await res.json())?.[0]?.id : 0) || 0
  await Promise.all(nets.map(async ([name, fn, to], i) => {
    if (!ready[i] || await queuePost(fn, o.fr, media, { to, report: id, ai: o.ai })) return
    report.results[name] = { error: 'envoi impossible cette fois' }
    if (id) await saveResult(id, name, report.results[name])
  }))
  // Sans suivi possible, le owner sait au moins que c'est parti.
  if (!id) await tg(token, 'sendMessage', { chat_id: OWNER_ID, text: '⚠️ Post envoyé, mais le bilan ne sera pas disponible. Vérifie tes réseaux.' })
}

export async function sendReport(token: string, r: Report): Promise<void> {
  // Buffer rend la main avant la fin de l'envoi : l'etat final se lit maintenant.
  const ids = Object.values(r.results).flatMap((v) => v.link?.startsWith('buffer:') ? [v.link.slice(7)] : [])
  const states = ids.length ? await postStates(ids) : {}
  // Facebook : la video est traitee depuis, dernier essai pour la mention IA.
  const fb = r.results.Facebook
  if (fb?.ai === 'todo') fb.ai = await labelPage(fb.link!.split('/').pop()!, 2) ? 'ok' : 'hand'
  let ok = 0, left = 0
  const label = (ai?: Ai) => ai === 'ok' ? ' · 🤖 mention IA' : ai ? ' · ⚠️ mention IA à ajouter à la main' : ''
  const good = (name: string, link: string, ai?: Ai) => { ok++; return '✅ ' + (/^https?:/.test(link) ? '<a href="' + esc(link).replace(/"/g, '&quot;') + '">' + esc(name) + '</a>' : esc(name)) + label(ai) }
  const lines = r.nets.map((name) => {
    const v = r.results[name]
    if (!v) return '❌ ' + name + ' : pas de réponse, vérifie avant de renvoyer'
    if (v.error) return '❌ ' + name + ' : ' + esc(v.error)
    if (!v.link?.startsWith('buffer:')) return good(name, v.link || '', v.ai)
    const s = states[v.link.slice(7)]
    if (v.remind && s?.status !== 'error') { left++; return '🔔 ' + name + ' : à finir sur ton téléphone, ouvre la notification Buffer' + (v.ai ? ' (et coche la mention IA dans YouTube)' : '') }
    if (s?.status === 'sent') return good(name, s.externalLink || '', v.ai)
    if (s?.status === 'error') return '❌ ' + name + ' : ' + esc(s.error?.message || 'publication refusée')
    return '⏳ ' + name + ' : ' + (s ? 'encore en cours d\'envoi' : 'état inconnu, Buffer ne répond pas')
  })
  const time = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(r.created_at)).replace(' ', ' à ')
  const text = ['📊 <b>' + esc(r.title) + '</b> - ' + time, ...(r.excerpt ? ['<i>' + esc(r.excerpt) + '</i>'] : []),
    ...(r.telegram ? ['', '✈️ Telegram', good(r.telegram.name, r.telegram.link)] : []),
    ...(lines.length ? ['', '🌐 Réseaux', ...lines] : []),
    '', ok + '/' + (r.nets.length + (r.telegram ? 1 : 0)) + ' publiés' + (left ? ', ' + left + ' à finir' : '')].join('\n')
  await tg(token, 'sendMessage', { chat_id: OWNER_ID, text, parse_mode: 'HTML', disable_web_page_preview: true })
}
