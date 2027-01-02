// ================================================================
//  daily-report - rapport quotidien prive de Francis le coq.
//
//  Chaque jour a 22h55 (heure de Paris, cron avec force:true),
//  envoie en DM (chat 6593812300) l'etat d'envoi des messages automatises,
//  par rubrique.
//
//  Source : RPC public.automation_report_today() qui lit la table
//  public.automation_sent : une ligne y est ecrite par chaque fonction
//  UNIQUEMENT apres une publication Telegram reussie. Un message est
//  marque OK (✅) s'il a ete REELLEMENT envoye aujourd hui.
//
//  { watch: true } : alerte si un creneau n'est pas parti 45 min apres l'heure, si la sauvegarde
//  du dimanche manque, ou si l'acces accorde par Meta arrive a sa fin.
//
//  Securite : header x-cron-secret == CRON_SECRET.
// ================================================================

import { readNets } from '../_shared/audience.ts'
import { bufferReport } from '../_shared/buffer.ts'
import { accessUntil, facebookReport } from '../_shared/facebook.ts'
import { slotOff, SLOTS, stopped } from '../_shared/feeds.ts'
import { instagramReport } from '../_shared/instagram.ts'
import { DAILY, podSettings } from '../_shared/podcast.ts'
import { db, markSent } from '../_shared/publish.ts'
import { threadsReport } from '../_shared/threads.ts'

const NL = String.fromCharCode(10)
const REPORT_CHAT_ID = 6593812300
const NETS = ['Threads', 'X', 'Facebook', 'Instagram', 'TikTok', 'YouTube']   // meme ordre que le bilan de /post ; les alertes d'abord
// Rubriques arretees par /stop, et points du jour arretes dans /podcast.
const idle = async () => { const [list, set] = await Promise.all([stopped(), podSettings()]); for (const k of DAILY) if (!set.slots[k].on) list.add('pod-' + k); return list }
const rank = (line: string) => NETS.findIndex((n) => new RegExp('^\\S+ ' + n + ' : ').test(line))

async function tfetch(input: string, init: RequestInit = {}, ms = 15000): Promise<Response> {
  return await globalThis.fetch(input, { ...init, signal: AbortSignal.timeout(ms) })
}

function parisHour(): number {
  const s = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }).format(new Date())
  return parseInt(s, 10)
}

async function fetchStatus(): Promise<{ day: string; crons: string[] } | null> {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) return null
  try {
    const res = await tfetch(url + '/rest/v1/rpc/automation_report_today', {
      method: 'POST',
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (!res.ok) { console.error('fetchStatus HTTP', res.status); return null }
    const data = await res.json()
    const crons = (data && Array.isArray(data.crons)) ? data.crons.map((x: any) => String(x)) : []
    const day = String((data && data.day) || new Date().toISOString().slice(0, 10))
    return { day, crons }
  } catch (e) { console.error('fetchStatus exception', String(e)); return null }
}

// Creneaux : _shared/feeds.ts (heure de Paris ; le post part 1 a 15 min plus tard, au hasard).
// off : rubriques arretees par /stop, affichees a part et jamais comptees comme manquantes.
function buildReport(day: string, crons: string[], off: Set<string>): string {
  const lines: string[] = ['📊 Rapport Francis - ' + day, '']
  let total = 0, okCount = 0, paused = 0
  for (const group of new Set(SLOTS.map((s) => s.group))) {
    lines.push(group)
    for (const s of SLOTS.filter((x) => x.group === group).sort((a, b) => a.time.localeCompare(b.time))) {
      const ok = crons.includes(s.job), pause = !ok && slotOff(s, off)
      if (pause) paused++
      else { total++; if (ok) okCount++ }
      lines.push((ok ? '✅ ' : pause ? '⏸️ ' : '❌ ') + s.time + ' ' + s.label)
    }
    lines.push('')
  }
  lines.push(okCount + '/' + total + ' messages envoyés')
  if (okCount < total) lines.push('(❌ = message NON envoyé aujourd\'hui, à vérifier)')
  if (paused) lines.push('(⏸️ = arrêté par toi, avec /stop ou /podcast)')
  return lines.join(NL)
}

async function sendDM(token: string, text: string): Promise<boolean> {
  try {
    const res = await tfetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: REPORT_CHAT_ID, text, disable_web_page_preview: true }),
    })
    const data = await res.json()
    if (!data || !data.ok) { console.error('sendDM:', JSON.stringify(data).slice(0, 200)); return false }
    return true
  } catch (e) { console.error('sendDM exception', String(e)); return false }
}

// -- Alerte : creneau pas parti 45 minutes apres l'heure, dont 1 a 15 de hasard (cron "watch",
//  toutes les 10 min). Un seul message par creneau et par jour, rien si tout va bien.
async function watch(token: string): Promise<string[]> {
  const status = await fetchStatus()
  if (!status) return []
  const at = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
  const [h, m] = at.slice(-5).split(':').map(Number), now = h * 60 + m
  const alert = async (key: string, text: string) => { if (!status.crons.includes('alert-' + key) && await sendDM(token, text)) await markSent('alert-' + key) }
  const due = SLOTS.map((s) => ({ ...s, since: now - Number(s.time.slice(0, 2)) * 60 - Number(s.time.slice(3, 5)) })).filter((s) => s.since >= 45 && s.since < 75 && !status.crons.includes(s.job))
  const off = due.length ? await idle() : new Set<string>(), late = due.filter((s) => !slotOff(s, off))
  for (const s of late) {
    await alert(s.job, '🚨 Pas encore partie' + NL + NL + s.group + ' - ' + s.time + ' ' + s.label + NL + NL + (s.job.startsWith('hot-wings') ? 'Cette photo vient du NAS : vérifie que le conteneur reddit-feed tourne. Il réessaie pendant 1 heure.' : s.job.startsWith('podcast') ? 'Google est sans doute saturé : le bot réessaie encore, et te prévient s\'il renonce.' : 'Elle peut attendre ta validation plus haut dans ce chat, ou le bot réessaie encore. Le rapport de 22h55 te dira si elle est passée.'))
  }
  // Lundi matin : la copie du dimanche est-elle arrivee sur le NAS ?
  if (at.startsWith('Mon') && now >= 540 && now < 570) {
    const res = await db('automation_sent?job_key=eq.backup&day=gte.' + new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10) + '&select=day&limit=1')
    if (res && !(await res.json()).length) await alert('backup', '🚨 Aucune sauvegarde cette semaine' + NL + NL + 'Vérifie que le conteneur reddit-feed tourne sur le NAS, avec le dernier feed.py.')
  }
  // 13 h, en plus du rapport de 22h55 : un releve de l'audience, pour les ecarts d'un jour a l'autre (/audience).
  if (now >= 780 && now < 790) await readNets(token)
  // 10 h : acces a Facebook et Instagram bientot fini ? Rappel a 14 et 7 jours, puis chaque jour de J-3 au lendemain.
  if (now >= 600 && now < 610) {
    const end = await accessUntil(), day = (t: number) => Date.parse(new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })), days = (day(end) - day(Date.now())) / 86400000
    if (end && [14, 7, 3, 2, 1, 0, -1].includes(days)) await alert('meta', '🔑 Facebook et Instagram : accès à renouveler' + NL + NL
      + (days >= 0 ? 'Meta limite l\'accès du bot au ' + new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long' }).format(new Date(end)) + (days ? ', dans ' + days + ' jour' + (days > 1 ? 's' : '') : ', aujourd\'hui') + '.' : 'L\'accès accordé par Meta est arrivé à sa fin.')
      + ' Ensuite, les publications peuvent s\'arrêter.' + NL + NL + '1. Ouvre developers.facebook.com/tools/explorer, choisis ton application et génère un jeton d\'accès.' + NL + '2. Tape ici /reseaux, touche « Facebook » puis « Nouveau jeton », et suis les indications.' + NL + 'Instagram suit automatiquement.')
  }
  return late.map((s) => s.job)
}

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })
  const botToken = Deno.env.get('BOT_TOKEN')
  if (!botToken) return new Response('missing config', { status: 500 })

  const input = await req.json().catch(() => null)
  if (input?.watch) return Response.json({ late: await watch(botToken) })
  let force = false
  let dryRun = false
  if (input?.force === true) force = true
  if (input?.dryRun === true) dryRun = true

  const h = parisHour()
  if (!force && !dryRun && h !== 23) {
    return new Response(JSON.stringify({ skipped: true, parisHour: h }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  const status = await fetchStatus()
  if (!status) return new Response('status unavailable', { status: 500 })
  const social = (await Promise.all([threadsReport, bufferReport, facebookReport, instagramReport].map((f) => f().catch((e) => { console.error('bilan reseaux', String(e)); return [] as string[] })))).flat().sort((a, b) => rank(a) - rank(b))
  const text = buildReport(status.day, status.crons, await idle()) + (social.length ? NL + NL + '🌐 Réseaux' + NL + social.join(NL) : '')

  if (dryRun) {
    return new Response(JSON.stringify({ parisHour: h, text }, null, 2), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  const ok = await sendDM(botToken, text)
  await readNets(botToken)   // releve de l'audience, pour /audience
  return new Response(JSON.stringify({ sent: ok, parisHour: h }), { status: 200, headers: { 'Content-Type': 'application/json' } })
})
