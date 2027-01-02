package io.github.franclecoq.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import org.json.JSONObject

/** Le poulailler : accueil, actu, jeux, $FRANC. */
class Accueil : ComponentActivity() {
  private lateinit var vue: WebView
  private lateinit var portefeuille: Portefeuille
  private var marges = "0,0"
  private var prete = false
  private val jeu = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r -> if (r.resultCode == Activity.RESULT_OK) js("__wallet()") }

  override fun onCreate(etat: Bundle?) {
    enableEdgeToEdge(SystemBarStyle.dark(0), SystemBarStyle.light(0, 0))
    super.onCreate(etat)
    portefeuille = Portefeuille(this)
    vue = WebView(this)
    val cadre = FrameLayout(this); cadre.addView(vue); setContentView(cadre)
    Passerelle.preparer(vue, ::recevoir)
    vue.webViewClient = JeuxLocaux(this, { Passerelle.dehors(this, it) }, { recreate() }) { it.evaluateJavascript("window.__marges&&__marges($marges)", null) }
    ViewCompat.setOnApplyWindowInsetsListener(cadre) { v, i ->
      val b = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()); val clavier = i.getInsets(WindowInsetsCompat.Type.ime()).bottom; val d = resources.displayMetrics.density
      v.setPadding(b.left, 0, b.right, clavier)
      marges = "${(b.top / d).toInt()},${if (clavier > 0) 0 else (b.bottom / d).toInt()}"
      js("__marges($marges)")
      WindowInsetsCompat.CONSUMED
    }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() = vue.evaluateJavascript("!!(window.__retour&&__retour())") { if (it != "true") moveTaskToBack(true) }
    })
    vue.loadUrl(JeuxLocaux.ORIGINE + "/www/index.html")
  }

  private fun js(code: String) { if (prete) vue.evaluateJavascript(code, null) }

  private fun recevoir(d: Passerelle.Demande) {
    if (Passerelle.commune(this, d)) return
    when (d.a) {
      "pret" -> { prete = true; js("__marges($marges)") }
      "barre" -> WindowCompat.getInsetsController(window, vue).isAppearanceLightStatusBars = d.o.optBoolean("claire")
      "reprise" -> Parties.reprendre(this) { d.repondre(it) }
      "version" -> d.repondre(JSONObject().put("nom", packageManager.getPackageInfo(packageName, 0).versionName))
      "solana" -> lifecycleScope.launch { d.repondre(portefeuille.adresse()) }
      "jouer" -> jeu.launch(Intent(this, Jeu::class.java).setData(Uri.parse(JeuxLocaux.ORIGINE + "/jeux/" + d.o.optString("jeu"))).putExtra("paysage", d.o.optBoolean("paysage")))
    }
  }

  override fun onPause() { Parties.copier(vue); super.onPause() }
  override fun onResume() { super.onResume(); js("__reveil()") }
  override fun onDestroy() { (vue.parent as? FrameLayout)?.removeView(vue); vue.destroy(); super.onDestroy() }
}
