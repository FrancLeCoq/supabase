package io.github.franclecoq.app

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JsResult
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.Toast
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONException
import org.json.JSONObject

/** Reglages communs aux deux ecrans, et la seule porte entre les pages et le telephone. */
object Passerelle {
  /** Ce qu'une page demande : [a] l'action, [o] ses details, [repondre] vers la page. */
  class Demande(val a: String, val o: JSONObject, val repondre: (Any?) -> Unit)

  @SuppressLint("SetJavaScriptEnabled")
  fun preparer(vue: WebView, recevoir: (Demande) -> Unit) {
    vue.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      mediaPlaybackRequiresUserGesture = false
      allowFileAccess = false
      allowContentAccess = false
      mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
      setSupportZoom(false)
      textZoom = 100
    }
    vue.setBackgroundColor(vue.context.getColor(R.color.prune))
    vue.overScrollMode = WebView.OVER_SCROLL_NEVER
    vue.isLongClickable = true
    vue.webChromeClient = Boites()
    // Seules les pages de l'appli, a leur adresse interne, voient « Coque ».
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
      WebViewCompat.addWebMessageListener(vue, "Coque", setOf(JeuxLocaux.ORIGINE)) { _, message, origine, principale, retour: JavaScriptReplyProxy ->
        if (!principale || !JeuxLocaux.estInterne(origine)) return@addWebMessageListener
        val o = try { JSONObject(message.data.orEmpty()) } catch (_: JSONException) { return@addWebMessageListener }
        recevoir(Demande(o.optString("a"), o) { r -> retour.postMessage(JSONObject().put("id", o.optInt("id")).put("r", r ?: JSONObject.NULL).toString()) })
      }
    }
  }

  /** Les actions que les deux ecrans partagent. Vrai si elle est traitee. */
  fun commune(act: Activity, d: Demande): Boolean {
    when (d.a) {
      "lien" -> dehors(act, Uri.parse(d.o.optString("url")))
      "vibre" -> vibrer(act, d.o.optLong("ms"))
      else -> return false
    }
    return true
  }

  // Le navigateur, Telegram, ou un wallet TON. Jamais d'« intent: », qui pourrait viser n'importe quelle appli.
  private val PERMIS = setOf("https", "tg", "tc", "ton", "tonkeeper", "tonkeeper-tc", "mytonwallet-tc", "mytonwallet")

  fun dehors(act: Activity, u: Uri) {
    if (u.scheme?.lowercase() !in PERMIS || JeuxLocaux.estInterne(u)) return
    try { act.startActivity(Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    catch (_: ActivityNotFoundException) { Toast.makeText(act, R.string.rien, Toast.LENGTH_LONG).show() }
  }

  private fun vibrer(act: Activity, ms: Long) {
    val v = if (Build.VERSION.SDK_INT >= 31) act.getSystemService(VibratorManager::class.java)?.defaultVibrator else @Suppress("DEPRECATION") act.getSystemService(Vibrator::class.java)
    if (v?.hasVibrator() == true) v.vibrate(VibrationEffect.createOneShot(ms.coerceIn(1, 120), VibrationEffect.DEFAULT_AMPLITUDE))
  }

  /** Les messages des jeux (alert, confirm), sans l'adresse technique qu'Android ecrit d'habitude au-dessus. */
  private class Boites : WebChromeClient() {
    override fun onJsAlert(vue: WebView, url: String?, message: String?, r: JsResult) = boite(vue, message, r, false)
    override fun onJsConfirm(vue: WebView, url: String?, message: String?, r: JsResult) = boite(vue, message, r, true)
    private fun boite(vue: WebView, message: String?, r: JsResult, choix: Boolean): Boolean {
      if ((vue.context as? Activity)?.isFinishing != false) { r.cancel(); return true }
      AlertDialog.Builder(vue.context).setMessage(message).setPositiveButton(android.R.string.ok) { _, _ -> r.confirm() }
        .apply { if (choix) setNegativeButton(android.R.string.cancel) { _, _ -> r.cancel() } }.setOnCancelListener { r.cancel() }.show()
      return true
    }
  }
}
