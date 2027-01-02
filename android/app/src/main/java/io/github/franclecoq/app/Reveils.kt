package io.github.franclecoq.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.media.AudioManager
import android.os.Build
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime

/** Un reveil. [jours] : bit 0 = lundi, 0 = une seule fois. [actu] : le dernier point d'actu d'abord ; sinon la sonnerie. */
data class Heure(val id: Int, val h: Int, val m: Int, val jours: Int, val actif: Boolean, val actu: Boolean) {
  fun apres(t: ZonedDateTime): ZonedDateTime = (0L..8L).map { t.toLocalDate().plusDays(it).atTime(h, m).atZone(t.zone) }.first { it.isAfter(t) && (jours == 0 || jours shr (it.dayOfWeek.value - 1) and 1 == 1) }
  fun json(): JSONObject = JSONObject().put("id", id).put("h", h).put("m", m).put("jours", jours).put("actif", actif).put("actu", actu)
}

/**
 * Les reveils. Android n'en retient qu'un a la fois : le prochain. Ils sont gardes dans la memoire lisible avant le premier deverrouillage,
 * pour sonner meme si le telephone a redemarre dans la nuit.
 */
object Reveils {
  const val SONNE = "io.github.franclecoq.app.SONNE"
  const val PAUSE_MIN = 10L
  val SONS = listOf("cocorico", "douce", "alerte", "perso")
  private const val MAX = 8

  fun protege(ctx: Context): Context = ctx.createDeviceProtectedStorageContext()
  private fun coffre(ctx: Context): SharedPreferences = protege(ctx).getSharedPreferences("reveils", Context.MODE_PRIVATE)
  private fun objet(ctx: Context, cle: String): JSONObject? = coffre(ctx).getString(cle, null)?.let { try { JSONObject(it) } catch (_: JSONException) { null } }
  private fun garder(ctx: Context, cle: String, o: JSONObject?) = coffre(ctx).edit().apply { if (o == null) remove(cle) else putString(cle, o.toString()) }.commit()

  fun perso(ctx: Context) = File(protege(ctx).filesDir, "sonnerie")

  class Reglages(val heures: List<Heure>, val son: String, val vibre: Boolean, val langue: String, val nom: String)

  fun lire(ctx: Context): Reglages {
    val o = objet(ctx, "tout") ?: JSONObject(); val l = o.optJSONArray("heures") ?: JSONArray()
    val heures = (0 until minOf(l.length(), MAX)).mapNotNull { l.optJSONObject(it) }
      .map { Heure(it.optInt("id"), it.optInt("h").coerceIn(0, 23), it.optInt("m").coerceIn(0, 59), it.optInt("jours") and 127, it.optBoolean("actif"), it.optBoolean("actu", true)) }.distinctBy { it.id }
    val son = o.optString("son").takeIf { it in SONS && (it != "perso" || perso(ctx).exists()) } ?: SONS[0]
    return Reglages(heures, son, o.optBoolean("vibre", true), if (o.optString("langue") == "en") "en" else "fr", o.optString("nom").take(60))
  }

  private fun ecrire(ctx: Context, r: Reglages) = garder(ctx, "tout", JSONObject().put("heures", JSONArray(r.heures.map { it.json() })).put("son", r.son).put("vibre", r.vibre).put("langue", r.langue).put("nom", r.nom))

  /** Ce que la page a regle. Tout est relu et borne par lire() ; le nom de la sonnerie choisie, lui, ne vient que du telephone. */
  fun regler(ctx: Context, o: JSONObject) {
    val nom = lire(ctx).nom; garder(ctx, "tout", JSONObject(o.toString()).put("nom", nom)); ecrire(ctx, lire(ctx))
    if (lire(ctx).heures.none { it.actif }) garder(ctx, "encore", null)
    poser(ctx)
  }

  fun choisir(ctx: Context, nom: String) { val r = lire(ctx); ecrire(ctx, Reglages(r.heures, "perso", r.vibre, r.langue, nom.take(60))) }

  /** Le prochain : une pause de dix minutes en cours, ou le plus proche des reveils allumes. */
  fun prochain(ctx: Context, t: ZonedDateTime = ZonedDateTime.now()): JSONObject? {
    val encore = objet(ctx, "encore")?.takeIf { it.optLong("quand") > t.toInstant().toEpochMilli() }
    val h = lire(ctx).heures.filter { it.actif }.map { it to it.apres(t).toInstant().toEpochMilli() }.minByOrNull { it.second }
    val suivant = h?.let { (x, q) -> JSONObject().put("quand", q).put("id", x.id).put("actu", x.actu) }
    return if (encore != null && (suivant == null || encore.optLong("quand") <= suivant.optLong("quand"))) encore else suivant
  }

  fun exact(ctx: Context) = Build.VERSION.SDK_INT < 31 || ctx.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

  fun poser(ctx: Context) {
    // Telephone eteint a l'heure dite : un reveil d'une seule fois ne doit pas sonner le lendemain.
    objet(ctx, "prevu")?.let { if (it.optLong("quand") < System.currentTimeMillis() - 60000) eteindre(ctx, it.optInt("id", -1)) }
    val am = ctx.getSystemService(AlarmManager::class.java); val p = prochain(ctx); garder(ctx, "prevu", p)
    val sonne = PendingIntent.getBroadcast(ctx, 1, Intent(ctx, Reveil::class.java).setAction(SONNE), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    if (p == null) { am.cancel(sonne); return }
    val voir = PendingIntent.getActivity(ctx, 2, Intent(ctx, Accueil::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    try {
      if (exact(ctx)) { am.setAlarmClock(AlarmManager.AlarmClockInfo(p.getLong("quand"), voir), sonne); return }
    } catch (_: SecurityException) { /* accord retire a l'instant */ }
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, p.getLong("quand"), sonne)
  }

  private fun eteindre(ctx: Context, id: Int) { val r = lire(ctx); ecrire(ctx, Reglages(r.heures.map { if (it.id == id && it.jours == 0) it.copy(actif = false) else it }, r.son, r.vibre, r.langue, r.nom)) }

  /** L'heure est venue : dit s'il faut l'actu, eteint un reveil d'une seule fois, et pose le suivant. */
  fun sonner(ctx: Context): Boolean {
    val p = objet(ctx, "prevu"); garder(ctx, "prevu", null); garder(ctx, "encore", null)
    if (p != null && p.has("id")) eteindre(ctx, p.optInt("id"))
    poser(ctx); return p?.optBoolean("actu", true) ?: true
  }

  /** Dans dix minutes, ou dans quelques secondes pour un essai. */
  fun encore(ctx: Context, actu: Boolean, ms: Long = PAUSE_MIN * 60000) { garder(ctx, "encore", JSONObject().put("quand", System.currentTimeMillis() + ms).put("actu", actu)); poser(ctx) }

  /** Tout ce que la page montre : les reglages, le prochain, et les accords qu'Android n'a pas encore donnes. */
  fun etat(ctx: Context): JSONObject {
    val r = lire(ctx); val a = ctx.getSystemService(AudioManager::class.java); val n = NotificationManagerCompat.from(ctx)
    return JSONObject().put("heures", JSONArray(r.heures.map { it.json() })).put("son", r.son).put("vibre", r.vibre).put("nom", if (perso(ctx).exists()) r.nom else "").put("prochain", prochain(ctx) ?: JSONObject.NULL)
      .put("exact", exact(ctx)).put("notif", n.areNotificationsEnabled()).put("plein", Build.VERSION.SDK_INT < 34 || n.canUseFullScreenIntent()).put("volume", a.getStreamVolume(AudioManager.STREAM_ALARM))
  }

  fun heure(ms: Long): String = Instant.ofEpochMilli(ms).atZone(ZoneId.systemDefault()).let { "%d:%02d".format(it.hour, it.minute) }
}

/** Reveille par Android : a l'heure dite, apres un redemarrage, un changement d'heure ou une mise a jour de l'appli. */
class Reveil : BroadcastReceiver() {
  override fun onReceive(ctx: Context, i: Intent) { if (i.action == Reveils.SONNE) Sonnerie.lancer(ctx, Reveils.sonner(ctx)) else Reveils.poser(ctx) }
}
