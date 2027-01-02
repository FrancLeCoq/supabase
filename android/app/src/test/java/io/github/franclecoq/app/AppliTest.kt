package io.github.franclecoq.app

import android.content.Intent
import android.net.Uri
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
class AppliTest {
  private val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()
  private fun rep(u: String) = JeuxLocaux.reponse(ctx, Uri.parse(u))
  private fun vue(a: android.app.Activity) = (a.findViewById<FrameLayout>(android.R.id.content).getChildAt(0) as FrameLayout).getChildAt(0) as WebView

  @Test fun lesDixSeptJeuxSontDansLAppli() {
    val s = ctx.assets.open("www/donnees.js").reader().readText(); val jeux = JSONArray(s.substring(s.indexOf("[{")))
    assertEquals(17, jeux.length())
    for (i in 0 until 17) { val r = rep(JeuxLocaux.ORIGINE + "/jeux/" + jeux.getJSONObject(i).getString("url")); assertEquals(200, r!!.statusCode); assertEquals("text/html", r.mimeType); assertTrue(r.data.read() > 0) }
  }

  @Test fun telegramEtPolicesViennentDeLAppli() {
    assertEquals("text/javascript", rep("https://telegram.org/js/telegram-web-app.js?59")!!.mimeType)
    assertEquals("text/css", rep("https://fonts.googleapis.com/css2?family=Bangers")!!.mimeType)
    assertEquals(404, rep(JeuxLocaux.ORIGINE + "/jeux/rien.png")!!.statusCode); assertEquals(404, rep(JeuxLocaux.ORIGINE + "/www/../../secret")!!.statusCode)
    assertNull(rep("https://mubqtnqulpyehkgubhnh.supabase.co/functions/v1/site-feed"))
    assertFalse(JeuxLocaux.estInterne(Uri.parse("http://appassets.androidplatform.net/"))); assertFalse(JeuxLocaux.estInterne(Uri.parse("https://appassets.androidplatform.net.pirate.com/")))
  }

  @Test fun laCopieDesPartiesSeRelit() {
    val t = """{"appli_serie":"1","appli_t":"5","x":"é\"\n🐓"}"""
    assertEquals(t, Parties.texte(JSONObject.quote(t))); assertNull(Parties.texte("\"\"")); assertNull(Parties.texte("null")); assertNull(Parties.texte(null)); assertNull(Parties.texte("\"{\\\"x\\\":1}\""))
    assertNull(Parties.lire(ctx)); Parties.ecrire(ctx, t); assertEquals("é\"\n🐓", Parties.lire(ctx)!!.getString("x"))
  }

  @Test fun adresseSolana() {
    val b = JSONArray("[6,221,246,225,215,101,161,147,217,203,225,70,206,235,121,172,28,180,133,237,95,91,55,145,58,140,245,133,126,255,0,169]")
    assertEquals("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", Portefeuille.base58(ByteArray(32) { b.getInt(it).toByte() })); assertEquals("1".repeat(32), Portefeuille.base58(ByteArray(32)))
  }

  @Test fun accueilSOuvreEtRetourQuitteSansFermer() {
    val c = Robolectric.buildActivity(Accueil::class.java).setup(); val v = vue(c.get())
    assertEquals(JeuxLocaux.ORIGINE + "/www/index.html", shadowOf(v).lastLoadedUrl); assertTrue(v.settings.domStorageEnabled); assertFalse(v.settings.allowFileAccess); assertFalse(v.settings.allowContentAccess)
    c.pause().stop().destroy()
  }

  @Test fun jeuEnPaysageEtRienDExterieur() {
    val i = Intent(ctx, Jeu::class.java).setData(Uri.parse(JeuxLocaux.ORIGINE + "/jeux/ChickenFight/")).putExtra("paysage", true)
    val c = Robolectric.buildActivity(Jeu::class.java, i).setup(); assertEquals(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE, c.get().requestedOrientation)
    assertEquals(JeuxLocaux.ORIGINE + "/jeux/ChickenFight/", shadowOf(vue(c.get())).lastLoadedUrl); c.pause().stop().destroy()
    for (u in listOf("https://pirate.com/jeux/x", JeuxLocaux.ORIGINE + "/www/index.html", "file:///data/x")) assertTrue(Robolectric.buildActivity(Jeu::class.java, Intent(ctx, Jeu::class.java).setData(Uri.parse(u))).create().get().isFinishing)
  }

  @Test fun liensDehors() {
    val a = Robolectric.buildActivity(Accueil::class.java).setup().get(); val s = shadowOf(a)
    for (u in listOf("intent://x#Intent;scheme=https;end", "file:///sdcard/x", "javascript:alert(1)", "content://x", "http://x.com", JeuxLocaux.ORIGINE + "/www/")) { Passerelle.dehors(a, Uri.parse(u)); assertNull(u, s.nextStartedActivity) }
    for (u in listOf("https://t.me/LeCoqFrancis", "tg://resolve?domain=x", "tc://?v=2")) { Passerelle.dehors(a, Uri.parse(u)); assertNotNull(u, s.nextStartedActivity) }
  }
}
