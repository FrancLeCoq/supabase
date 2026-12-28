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

import { bufferReport } from '../_shared/buffer.ts'
import { accessUntil } from '../_shared/facebook.ts'
import { instagramReport } from '../_shared/instagram.ts'
import { db, markSent } from '../_shared/publish.ts'

const NL = String.fromCharCode(10)
const REPORT_CHAT_ID = 6593812300

// Libelles = heure de PARIS (figee toute l'annee) ; le post part 1 a 15 min plus tard, au hasard. Le tri se fait sur ces 5
// premiers caracteres "HH:MM". Les cles = job_key ecrits dans automation_sent.
interface Group { title: string; items: [string, string][] }
const GROUPS: Group[] = [
  {
    title: '🌍 World',
    items: [
      ['world-morning', '07:00 Réveil Info'],
      ['world-eco', '10:40 Cocorico Éco'],
      ['world-midday', '13:25 Actu Midi'],
      ['world-tech', '16:10 Cocorico Tech'],
      ['world-evening', '18:00 Le Monde ce Soir'],
    ],
  },
  {
    title: '🇫🇷 French Coop',
    items: [
      ['fr-morning', '11:35 Le Coq de Midi'],
      ['fr-eu', '15:15 Le Cocorico Express'],
      ['fr-evening', '20:45 Le Cocorico du Soir'],
    ],
  },
  {
    title: '🪙 Crypto',
    items: [
      ['franc-gm', '07:55 Morning'],
      ['daily-fact-pump-morning', '09:45 Dump'],
      ['franc-crypto-midi', '12:30 Midday'],
      ['daily-fact-pump', '17:05 Pump'],
      ['franc-news', '19:50 Evening'],
    ],
  },
  {
    title: '🌶️ Hot',
    items: [
      ['hot-morning', '10:10 Hot matin'],
      ['hot-midday', '13:10 Hot midi'],
      ['hot-evening', '20:10 Hot soir'],
      ['hot-wings-noon', '14:20 Photo Hot Wings'],
      ['hot-wings-evening', '21:40 Photo du soir'],
    ],
  },
  {
    title: '🏁 Racing',
    items: [
      ['racing-news', '18:55 Actu F1 / MotoGP'],
    ],
  },
  {
    title: '🐓 General',
    items: [
      ['franc-gm-joke', '08:50 Bonjour'],
      ['franc-gn', '22:30 GN'],
    ],
  },
]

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

function buildReport(day: string, crons: string[]): string {
  const has = (job: string) => crons.indexOf(job) >= 0
  let total = 0
  let okCount = 0
  const lines: string[] = ['📊 Rapport Francis - ' + day, '']
  for (const g of GROUPS) {
    lines.push(g.title)
    // Tri chronologique par l'heure en tête de label ("HH:MM ...") pour la lisibilité.
    const items = g.items.slice().sort((a, b) => a[1].slice(0, 5).localeCompare(b[1].slice(0, 5)))
    for (const [job, label] of items) {
      total++
      const ok = has(job)
      if (ok) okCount++
      lines.push((ok ? '✅ ' : '❌ ') + label)
    }
    lines.push('')
  }
  lines.push(okCount + '/' + total + ' messages envoyes')
  if (okCount < total) lines.push('(❌ = message NON envoye aujourd hui - a verifier)')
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
  const late = GROUPS.flatMap((g) => g.items.map(([job, label]) => ({ job, label, title: g.title, since: now - Number(label.slice(0, 2)) * 60 - Number(label.slice(3, 5)) })))
    .filter((s) => s.since >= 45 && s.since < 75 && !status.crons.includes(s.job))
  for (const s of late) {
    await alert(s.job, '🚨 Pas encore partie' + NL + NL + s.title + ' - ' + s.label + NL + NL + (s.job.startsWith('hot-wings') ? 'Cette photo vient du NAS : vérifie que le conteneur reddit-feed tourne. Il réessaie pendant 1 heure.' : 'Elle peut attendre ta validation plus haut dans ce chat, ou le bot réessaie encore. Le rapport de 22h55 te dira si elle est passée.'))
  }
  // Lundi matin : la copie du dimanche est-elle arrivee sur le NAS ?
  if (at.startsWith('Mon') && now >= 540 && now < 570) {
    const res = await db('automation_sent?job_key=eq.backup&day=gte.' + new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10) + '&select=day&limit=1')
    if (res && !(await res.json()).length) await alert('backup', '🚨 Aucune sauvegarde cette semaine' + NL + NL + 'Vérifie que le conteneur reddit-feed tourne sur le NAS, avec le dernier feed.py.')
  }
  // 10 h : acces a Facebook et Instagram bientot fini ? Rappel a 14 et 7 jours, puis chaque jour de J-3 au lendemain.
  if (now >= 600 && now < 610) {
    const end = await accessUntil(), day = (t: number) => Date.parse(new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })), days = (day(end) - day(Date.now())) / 86400000
    if (end && [14, 7, 3, 2, 1, 0, -1].includes(days)) await alert('meta', '🔑 Facebook et Instagram : accès à renouveler' + NL + NL
      + (days >= 0 ? 'Meta limite l\'accès du bot au ' + new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long' }).format(new Date(end)) + (days ? ', dans ' + days + ' jour' + (days > 1 ? 's' : '') : ', aujourd\'hui') + '.' : 'L\'accès accordé par Meta est arrivé à sa fin.')
      + ' Ensuite, les publications peuvent s\'arrêter.' + NL + NL + '1. Ouvre developers.facebook.com/tools/explorer, choisis ton application et génère un jeton d\'accès.' + NL + '2. Renvoie ici : /facebook JETON ID_APPLICATION CLE_SECRETE' + NL + 'Instagram suit automatiquement.')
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
  const social = (await Promise.all([bufferReport, instagramReport].map((f) => f().catch((e) => { console.error('bilan reseaux', String(e)); return [] as string[] })))).flat()
  const text = buildReport(status.day, status.crons) + (social.length ? NL + NL + '🌐 Reseaux' + NL + social.join(NL) : '')

  if (dryRun) {
    return new Response(JSON.stringify({ parisHour: h, text }, null, 2), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  const ok = await sendDM(botToken, text)
  return new Response(JSON.stringify({ sent: ok, parisHour: h }), { status: 200, headers: { 'Content-Type': 'application/json' } })
})
