package io.github.franclecoq.app

import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import java.time.format.DateTimeParseException

/** Le dernier point d'actu, charge en entier avant d'etre lu : il ne se coupe pas au milieu. */
class Point(val quoi: String, val titre: String, val sujets: List<String>, val adresse: String, val fichier: File? = null) {
  companion object {
    private const val BASE = "https://mubqtnqulpyehkgubhnh.supabase.co"
    private const val SON = "$BASE/storage/v1/object/public/podcasts/"
    private const val AGE_MAX = 16 * 3600000L   // plus vieux, ce n'est plus de l'actu : la sonnerie prend le relais
    private const val TAILLE_MAX = 12_000_000
    private val NOMS = mapOf("morning" to ("Point du matin" to "Morning brief"), "midday" to ("Point de la mi-journée" to "Midday brief"), "evening" to ("Point du soir" to "Evening brief"))

    fun choisir(o: JSONObject, langue: String, maintenant: Long = System.currentTimeMillis()): Point? {
      val l = o.optJSONArray("podcasts") ?: return null
      return (0 until l.length()).mapNotNull { l.optJSONObject(it) }.filter { it.optString("kind") in NOMS }
        .mapNotNull { p -> (try { Instant.parse(p.optString("le").replace("+00:00", "Z")).toEpochMilli() } catch (_: DateTimeParseException) { null })?.let { p to it } }
        .filter { (_, le) -> maintenant - le < AGE_MAX }.maxByOrNull { it.second }?.let { (p, _) ->
          val x = p.optJSONObject(langue) ?: return null; val u = x.optString("audio"); val s = x.optJSONArray("topics"); val n = NOMS.getValue(p.optString("kind"))
          if (!u.startsWith(SON)) null else Point(if (langue == "en") n.second else n.first, x.optString("title"), if (s == null) emptyList() else (0 until minOf(s.length(), 6)).map { s.optString(it) }, u)
        }
    }

    private fun lire(u: String): ByteArray {
      val c = URL(u).openConnection() as HttpURLConnection
      try {
        c.connectTimeout = 7000; c.readTimeout = 7000
        if (c.responseCode != 200) throw IOException("HTTP " + c.responseCode)
        return c.inputStream.use { e -> val s = java.io.ByteArrayOutputStream(); val t = ByteArray(32768); while (true) { val n = e.read(t); if (n < 0) break; s.write(t, 0, n); if (s.size() > TAILLE_MAX) throw IOException("trop gros") }; s.toByteArray() }
      } finally { c.disconnect() }
    }

    /** Hors du fil principal. null : pas de reseau, pas de point recent, fichier abime. */
    fun charger(dossier: File, langue: String): Point? = try {
      choisir(JSONObject(String(lire("$BASE/functions/v1/site-feed?reveil=1"))), langue)?.let { p ->
        val son = lire(p.adresse); if (son.size < 20000) null else { val f = File(dossier, "point.mp3"); f.writeBytes(son); Point(p.quoi, p.titre, p.sujets, p.adresse, f) }
      }
    } catch (_: IOException) { null } catch (_: JSONException) { null } catch (_: RuntimeException) { null }
  }
}
