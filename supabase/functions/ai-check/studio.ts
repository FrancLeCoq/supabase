// ================================================================
//  ai-check/studio.ts — essais de podcast du owner : faire ecouter un son a Gemini, lui faire dire un dialogue.
//  Les sons passent par l'espace prive « uploads » (effaces par son menage, au bout d'une heure environ). Rien n'est publie.
// ================================================================
import { tfetch } from '../_shared/ai.ts'
import { addUpload, inAnHour, readFile, readLink, saveFile, uploadLink } from '../_shared/uploads.ts'

const url = (model: string) => 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent'
const post = (model: string, key: string, body: unknown) => tfetch(url(model), { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) }, 140000)
const box = () => addUpload({ kind: 'post', text: 'studio', media: '', gif: false, done: true, ...inAnHour() })

// Lien prive ou deposer un son.
export async function drop() { const u = await box(); return u ? { id: u.id, link: await uploadLink(u.id) } : { error: 'table uploads' } }

const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s) }
export async function listen(o: { id: number; mime?: string; ask: string; model?: string; json?: boolean }, key: string) {
  const file = await readFile(Number(o.id)); if (!file) return { error: 'son introuvable' }
  const res = await post(o.model || 'gemini-3.5-flash-lite', key, { contents: [{ parts: [{ inlineData: { mimeType: o.mime || 'audio/mp3', data: b64(new Uint8Array(await file.arrayBuffer())) } }, { text: o.ask }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 16000 } })
  const j = await res.json().catch(() => null)
  return { http: res.status, text: j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || JSON.stringify(j).slice(0, 600), use: j?.usageMetadata }
}
// request : corps complet de generateContent. Rend le texte du modele, ou un lien de lecture prive, valable deux heures.
export async function say(o: { model: string; request: unknown }, key: string) {
  const t0 = Date.now(), res = await post(o.model, key, o.request), j = await res.json().catch(() => null)
  const parts = (j?.candidates?.[0]?.content?.parts || []).filter((p: any) => p.inlineData?.data)
  const text = (j?.candidates?.[0]?.content?.parts || []).filter((p: any) => p.text && !p.thought).map((p: any) => p.text).join('')
  if (!parts.length) return text ? { http: res.status, ms: Date.now() - t0, text, use: j.usageMetadata } : { http: res.status, error: JSON.stringify(j).slice(0, 900) }
  const raw = parts.map((p: any) => Uint8Array.from(atob(p.inlineData.data), (c) => c.charCodeAt(0))), all = new Uint8Array(raw.reduce((n: number, b: Uint8Array) => n + b.length, 0))
  let at = 0; for (const b of raw) { all.set(b, at); at += b.length }
  const u = await box(), saved = !!u && await saveFile(u.id, all)
  return { http: res.status, ms: Date.now() - t0, mime: parts[0].inlineData.mimeType, parts: parts.length, bytes: all.length, end: j.candidates[0].finishReason, use: j.usageMetadata, id: u?.id, link: saved ? await readLink(u!.id) : 'depot refuse' }
}
