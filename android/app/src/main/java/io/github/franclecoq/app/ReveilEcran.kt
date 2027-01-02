package io.github.franclecoq.app

import android.content.Intent
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextClock
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

/** L'ecran du reveil, par-dessus l'ecran verrouille. Sans page web : il s'ouvre meme juste apres un redemarrage. */
class ReveilEcran : ComponentActivity() {
  private lateinit var quoi: TextView
  private lateinit var titre: TextView
  private lateinit var sujets: TextView
  private lateinit var debout: TextView
  private val en by lazy { Reveils.lire(this).langue == "en" }
  private val police by lazy { Typeface.createFromAsset(assets, "polices/fredoka.ttf") }
  private fun dit(fr: String, an: String) = if (en) an else fr
  private fun dp(x: Int) = (x * resources.displayMetrics.density).toInt()

  override fun onCreate(etat: Bundle?) {
    enableEdgeToEdge(SystemBarStyle.dark(0), SystemBarStyle.dark(0))
    super.onCreate(etat)
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) } else @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); volumeControlStream = AudioManager.STREAM_ALARM
    if (Sonnerie.enCours == null) { finish(); return }

    val cadre = FrameLayout(this); cadre.background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(0xFF2A1C66.toInt(), 0xFF8C3283.toInt(), 0xFFF58E7C.toInt(), 0xFFFFC36B.toInt()))
    val pile = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL }
    pile.addView(TextClock(this).apply { format24Hour = "H:mm"; format12Hour = "h:mm"; typeface = police; setTextColor(Color.WHITE); textSize = 92f; includeFontPadding = false; gravity = Gravity.CENTER })
    // Francis, debout sur la carte.
    pile.addView(ImageView(this).apply { setImageBitmap(assets.open("www/i/francis.webp").use { BitmapFactory.decodeStream(it) }); scaleType = ImageView.ScaleType.FIT_END; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, LinearLayout.LayoutParams(dp(190), 0, 1.15f))
    quoi = texte(17f, 0xFFFFE08A.toInt()); titre = texte(23f, Color.WHITE); sujets = texte(16f, 0xFFFFF0F8.toInt())
    val carte = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; background = fond(0xE62A0F33.toInt(), 26); setPadding(dp(20), dp(16), dp(20), dp(18)); addView(quoi); addView(titre); addView(sujets) }
    pile.addView(ScrollView(this).apply { addView(carte); isVerticalScrollBarEnabled = false }, large(0, 1f, 0))
    debout = bouton(dit("Je suis réveillé, j’écoute la fin", "I’m up, let me hear the rest"), 0xF2FFF9FD.toInt(), 0xFF2A0F33.toInt(), 17f) { geste(Sonnerie.DEBOUT) }
    pile.addView(debout, large(dp(54), 0f, 12))
    pile.addView(bouton(dit("Encore 10 minutes", "10 more minutes"), 0xFF2A0F33.toInt(), Color.WHITE, 19f) { geste(Sonnerie.ENCORE) }, large(dp(64), 0f, 12))
    pile.addView(bouton(dit("Arrêter", "Stop"), 0xFF1B8A51.toInt(), Color.WHITE, 23f) { geste(Sonnerie.ARRETER) }, large(dp(76), 0f, 12))
    cadre.addView(pile); setContentView(cadre)
    ViewCompat.setOnApplyWindowInsetsListener(cadre) { v, i -> val b = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()); v.setPadding(b.left + dp(20), b.top + dp(26), b.right + dp(20), b.bottom + dp(20)); WindowInsetsCompat.CONSUMED }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) { override fun handleOnBackPressed() {} })   // un geste endormi ne coupe rien
  }

  override fun onStart() { super.onStart(); Sonnerie.ecran = ::montrer; montrer() }
  override fun onStop() { Sonnerie.ecran = null; super.onStop() }

  private fun montrer() {
    val s = Sonnerie.enCours ?: run { finish(); return }
    if (isFinishing) return
    val p = s.point.takeIf { s.phase == Sonnerie.Phase.ACTU }
    quoi.text = when (s.phase) { Sonnerie.Phase.CHARGE -> dit("Je vais chercher l’actu…", "Fetching the news…"); Sonnerie.Phase.ACTU -> p?.quoi; Sonnerie.Phase.SONNE -> "Cocorico !" }
    titre.text = p?.titre ?: dit("Debout, c’est l’heure !", "Time to get up!")
    sujets.text = p?.sujets?.joinToString("\n") { "•  $it" }; sujets.visibility = if (p?.sujets.isNullOrEmpty()) View.GONE else View.VISIBLE
    debout.visibility = if (p != null && !s.debout) View.VISIBLE else View.GONE
  }

  private fun geste(a: String) { startService(Intent(this, Sonnerie::class.java).setAction(a)) }
  private fun texte(taille: Float, couleur: Int) = TextView(this).apply { textSize = taille; setTextColor(couleur); typeface = police; setLineSpacing(0f, 1.08f); setPadding(0, 0, 0, dp(4)) }
  private fun fond(couleur: Int, rayon: Int) = GradientDrawable().apply { setColor(couleur); cornerRadius = dp(rayon).toFloat() }
  private fun large(h: Int, poids: Float, haut: Int) = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, h, poids).apply { topMargin = dp(haut) }
  private fun bouton(t: String, couleur: Int, encre: Int, taille: Float, faire: () -> Unit) = TextView(this).apply {
    text = t; textSize = taille; setTextColor(encre); typeface = police; gravity = Gravity.CENTER; isClickable = true; isFocusable = true; setPadding(dp(14), 0, dp(14), 0)
    background = RippleDrawable(ColorStateList.valueOf(0x55FFFFFF), fond(couleur, 40), null); setOnClickListener { faire() }
    ViewCompat.setAccessibilityDelegate(this, object : androidx.core.view.AccessibilityDelegateCompat() { override fun onInitializeAccessibilityNodeInfo(h: View, i: androidx.core.view.accessibility.AccessibilityNodeInfoCompat) { super.onInitializeAccessibilityNodeInfo(h, i); i.className = "android.widget.Button" } })
  }
}
