package io.github.franclecoq.app

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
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

/** Le poulailler : accueil, actu, podcasts, jeux, $FRANC, et le reglage du reveil. */
class Accueil : ComponentActivity() {
  private lateinit var vue: WebView
  private lateinit var portefeuille: Portefeuille
  private var marges = "0,0"
  private var prete = false
  private val jeu = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r -> if (r.resultCode == Activity.RESULT_OK) js("__wallet()") }

  private var apresSonnerie: ((Boolean) -> Unit)? = null
  private val sonnerie = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
    val suite = apresSonnerie; apresSonnerie = null; val u = if (r.resultCode == Activity.RESULT_OK) MaSonnerie.choisie(r.data) else null
    if (u == null) suite?.invoke(true) else MaSonnerie.copier(this, u) { ok -> suite?.invoke(ok) }
  }
  private val notifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
    if (!ok && Build.VERSION.SDK_INT >= 33 && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) ouvrir(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
    else js("__reveil()")
  }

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
    Ecoute.taire = { js("__taire()") }; Reveils.poser(this)   // un arret force efface le reveil d'Android : on le repose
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
      "reveils" -> d.repondre(Reveils.etat(this))
      "reveil_regler" -> { Reveils.regler(this, d.o.optJSONObject("tout") ?: JSONObject()); d.repondre(Reveils.etat(this)) }
      "reveil_essai" -> { Reveils.encore(this, d.o.optBoolean("actu"), 10000); d.repondre(Reveils.etat(this)) }
      "reveil_accord" -> accord(d.o.optString("quoi"))
      "sonnerie" -> {
        apresSonnerie = { ok -> d.repondre(Reveils.etat(this).put("ratee", !ok)) }
        try { sonnerie.launch(if (d.o.optString("ou") == "telephone") MaSonnerie.telephone(d.o.optString("titre")) else MaSonnerie.fichier()) } catch (_: ActivityNotFoundException) { apresSonnerie?.invoke(false); apresSonnerie = null }
      }
      "ecoute" -> Ecoute.dire(this, d.o.optBoolean("joue"), d.o.optString("titre"), d.o.optBoolean("en"))
      "jouer" -> jeu.launch(Intent(this, Jeu::class.java).setData(Uri.parse(JeuxLocaux.ORIGINE + "/jeux/" + d.o.optString("jeu"))).putExtra("paysage", d.o.optBoolean("paysage")))
    }
  }

  /** Les trois accords du reveil : afficher une notification, sonner a l'heure exacte, s'ouvrir par-dessus l'ecran verrouille. */
  private fun accord(quoi: String) {
    val moi = Uri.parse("package:$packageName")
    when {
      quoi == "notif" && Build.VERSION.SDK_INT >= 33 -> notifications.launch(Manifest.permission.POST_NOTIFICATIONS)
      quoi == "notif" -> ouvrir(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
      quoi == "exact" && Build.VERSION.SDK_INT >= 31 -> ouvrir(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, moi))
      quoi == "plein" && Build.VERSION.SDK_INT >= 34 -> ouvrir(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, moi))
      quoi == "volume" -> ouvrir(Intent(Settings.ACTION_SOUND_SETTINGS))
    }
  }
  private fun ouvrir(i: Intent) { try { startActivity(i) } catch (_: ActivityNotFoundException) { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) } }

  override fun onPause() { Parties.copier(vue); super.onPause() }
  override fun onResume() { super.onResume(); js("__reveil()") }
  override fun onDestroy() { Ecoute.taire = null; stopService(Intent(this, Ecoute::class.java)); (vue.parent as? FrameLayout)?.removeView(vue); vue.destroy(); super.onDestroy() }
}
