package io.github.franclecoq.app

import android.content.Intent
import android.content.pm.ActivityInfo
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/** Un jeu, en plein ecran. L'accueil reste ouvert derriere ; fermer le jeu libere sa memoire et coupe son son. */
class Jeu : ComponentActivity() {
  private lateinit var vue: WebView
  private var retourLe = 0L

  override fun onCreate(etat: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(etat)
    val adresse = intent.data
    if (adresse == null || !JeuxLocaux.estInterne(adresse) || !adresse.path.orEmpty().startsWith("/jeux/")) { finish(); return }
    requestedOrientation = if (intent.getBooleanExtra("paysage", false)) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
    vue = WebView(this)
    val cadre = FrameLayout(this); cadre.setBackgroundColor(getColor(R.color.prune)); cadre.addView(vue); setContentView(cadre)
    WindowCompat.getInsetsController(window, cadre).apply { systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE; hide(WindowInsetsCompat.Type.systemBars()) }
    ViewCompat.setOnApplyWindowInsetsListener(cadre) { v, i ->
      val b = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      v.setPadding(b.left, b.top, b.right, maxOf(b.bottom, i.getInsets(WindowInsetsCompat.Type.ime()).bottom)); WindowInsetsCompat.CONSUMED
    }
    Passerelle.preparer(vue) { d -> if (d.a == "lien") sortir(Uri.parse(d.o.optString("url"))) else if (!Passerelle.commune(this, d) && d.a == "fermer") finish() }
    vue.webViewClient = JeuxLocaux(this, ::sortir, { finish() }) {}
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() = vue.evaluateJavascript("!!(window.__retour&&__retour())") { if (it != "true") quitter() }
    })
    vue.loadUrl(adresse.toString())
  }

  // Deux retours de suite : un geste malheureux ne coupe pas la partie.
  private fun quitter() {
    val t = SystemClock.uptimeMillis()
    if (t - retourLe < 3000) finish() else { retourLe = t; Toast.makeText(this, R.string.encore, Toast.LENGTH_SHORT).show() }
  }

  /** « Connecter mon wallet » dans un jeu ouvre l'ecran $FRANC de l'appli, pas le navigateur. */
  private fun sortir(u: Uri) {
    val site = u.host == "franclecoq.github.io" && u.path.orEmpty().startsWith("/Wallet"); val bot = u.host == "t.me" && u.path.orEmpty().startsWith("/FrancisLeCoqBot/wallet")
    if (site || bot) { setResult(RESULT_OK, Intent()); finish() } else Passerelle.dehors(this, u)
  }

  override fun onPause() { if (::vue.isInitialized) { Parties.copier(vue); vue.onPause() }; super.onPause() }
  override fun onResume() { super.onResume(); if (::vue.isInitialized) vue.onResume() }
  override fun onDestroy() { if (::vue.isInitialized) { (vue.parent as? FrameLayout)?.removeView(vue); vue.destroy() }; super.onDestroy() }
}
