package io.github.franclecoq.app

import android.content.Context
import android.util.AtomicFile
import android.webkit.WebView
import org.json.JSONException
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors

/**
 * Copie de secours des parties. Les jeux gardent tout dans la memoire privee de l'appli ; a chaque pause, on en ecrit une copie
 * dans parties.json. Ce fichier, et lui seul, entre dans la sauvegarde d'Android.
 */
object Parties {
  private val fil = Executors.newSingleThreadExecutor()
  private fun fichier(ctx: Context) = AtomicFile(File(ctx.filesDir, "parties.json"))

  /** « appli_serie » existe des que l'accueil s'est ouvert : sans lui, la memoire n'est pas prete et n'ecrase pas la bonne copie. */
  private const val LIRE = "(()=>{if(!localStorage.getItem('appli_serie'))return '';localStorage.setItem('appli_t',String(Date.now()));return JSON.stringify(localStorage)})()"

  fun copier(vue: WebView) {
    val ctx = vue.context.applicationContext
    vue.evaluateJavascript(LIRE) { r -> texte(r)?.let { t -> fil.execute { ecrire(ctx, t) } } }
  }

  /** evaluateJavascript rend une chaine JSON : on en sort le texte, et on refuse tout ce qui n'est pas une vraie copie. */
  fun texte(r: String?): String? = try {
    (JSONTokener(r.orEmpty()).nextValue() as? String)?.takeIf { it.length > 2 && JSONObject(it).has("appli_serie") }
  } catch (_: JSONException) { null }

  fun ecrire(ctx: Context, t: String) {
    val f = fichier(ctx)
    val s = try { f.startWrite() } catch (_: IOException) { return }
    try { s.write(t.toByteArray()); f.finishWrite(s) } catch (_: IOException) { f.failWrite(s) }
  }

  fun lire(ctx: Context): JSONObject? = try { JSONObject(String(fichier(ctx).readFully())) } catch (_: IOException) { null } catch (_: JSONException) { null }

  fun reprendre(ctx: Context, suite: (JSONObject?) -> Unit) { fil.execute { val o = lire(ctx); ctx.mainExecutor.execute { suite(o) } } }
}
