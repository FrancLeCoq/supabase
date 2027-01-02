package io.github.franclecoq.app

import android.content.Context
import android.net.Uri
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.ByteArrayInputStream
import java.io.IOException

/**
 * Sert les pages et les jeux depuis l'appli, a une adresse interne qui n'existe pas sur Internet.
 * Deux fichiers que les jeux prennent d'habitude en ligne (Telegram, polices) sont remplaces par ceux de l'appli.
 * Toute autre page part dans le navigateur du telephone : rien d'exterieur ne s'affiche ici.
 */
class JeuxLocaux(private val ctx: Context, private val dehors: (Uri) -> Unit, private val panne: () -> Unit, private val prete: (WebView) -> Unit) : WebViewClient() {
  override fun shouldInterceptRequest(vue: WebView, r: WebResourceRequest): WebResourceResponse? = reponse(ctx, r.url)

  override fun shouldOverrideUrlLoading(vue: WebView, r: WebResourceRequest): Boolean {
    if (estInterne(r.url)) return false
    if (r.isForMainFrame || r.hasGesture()) dehors(r.url)
    return true
  }

  override fun onPageFinished(vue: WebView, url: String?) = prete(vue)

  // Le moteur d'affichage a ete coupe (memoire pleine) : on repart proprement au lieu de fermer l'appli.
  override fun onRenderProcessGone(vue: WebView, d: RenderProcessGoneDetail): Boolean { panne(); return true }

  companion object {
    const val HOTE = "appassets.androidplatform.net"
    const val ORIGINE = "https://$HOTE"
    private val TYPES = mapOf(
      "html" to "text/html", "js" to "text/javascript", "mjs" to "text/javascript", "css" to "text/css", "json" to "application/json", "webmanifest" to "application/json",
      "png" to "image/png", "jpg" to "image/jpeg", "jpeg" to "image/jpeg", "webp" to "image/webp", "svg" to "image/svg+xml", "gif" to "image/gif", "ico" to "image/x-icon",
      "mp3" to "audio/mpeg", "ogg" to "audio/ogg", "wav" to "audio/wav", "mp4" to "video/mp4", "woff2" to "font/woff2", "glb" to "model/gltf-binary", "wasm" to "application/wasm",
    )

    fun estInterne(u: Uri) = u.scheme == "https" && u.host == HOTE

    fun reponse(ctx: Context, u: Uri): WebResourceResponse? = when {
      estInterne(u) -> fichier(ctx, u.path.orEmpty().trimStart('/'))
      u.host == "telegram.org" && u.path == "/js/telegram-web-app.js" -> fichier(ctx, "www/telegram.js")
      u.host == "fonts.googleapis.com" -> fichier(ctx, "www/polices/polices.css")
      else -> null
    }

    private fun fichier(ctx: Context, demande: String): WebResourceResponse {
      val voie = if (demande.isEmpty() || demande.endsWith("/")) demande + "index.html" else demande
      if (voie.split('/').none { it == ".." }) {
        try {
          val type = TYPES[voie.substringAfterLast('.', "").lowercase()] ?: "application/octet-stream"
          val texte = type.startsWith("text/") || type == "application/json" || type == "image/svg+xml"
          return WebResourceResponse(type, if (texte) "utf-8" else null, 200, "OK", mapOf("Access-Control-Allow-Origin" to "*", "Cache-Control" to "no-cache"), ctx.assets.open(voie))
        } catch (_: IOException) { /* absent : 404 */ }
      }
      return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", mapOf("Access-Control-Allow-Origin" to "*"), ByteArrayInputStream(ByteArray(0)))
    }
  }
}
