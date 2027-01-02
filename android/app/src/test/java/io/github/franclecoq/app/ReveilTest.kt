package io.github.franclecoq.app

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.os.Looper
import android.view.ViewGroup
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager
import java.time.ZoneId
import java.time.ZonedDateTime

@RunWith(RobolectricTestRunner::class)
class ReveilTest {
  private val ctx = ApplicationProvider.getApplicationContext<Context>()
  private val am = ctx.getSystemService(AlarmManager::class.java)
  private val paris = ZoneId.of("Europe/Paris")
  private fun le(j: Int, h: Int, m: Int = 0) = ZonedDateTime.of(2027, 1, j, h, m, 0, 0, paris)   // le 4 janvier 2027 est un lundi
  private fun tout(vararg h: Heure, son: String = "douce") = JSONObject().put("heures", JSONArray(h.map { it.json() })).put("son", son).put("vibre", true).put("langue", "fr")
  @Before fun droits() = ShadowAlarmManager.setCanScheduleExactAlarms(true)

  @Test fun leProchainReveil() {
    val semaine = Heure(1, 7, 0, 31, true, true)
    assertEquals(le(4, 7), semaine.apres(le(2, 9))); assertEquals(le(4, 7), semaine.apres(le(4, 6, 59))); assertEquals(le(5, 7), semaine.apres(le(4, 7))); assertEquals(le(11, 7), semaine.apres(le(8, 7)))
    val lundi = Heure(2, 7, 0, 1, true, true); assertEquals(le(11, 7), lundi.apres(le(4, 7))); val fois = Heure(3, 7, 0, 0, true, true); assertEquals(le(3, 7), fois.apres(le(2, 8))); assertEquals(le(2, 7), fois.apres(le(2, 6)))
    // Nuit du changement d'heure : 2h30 n'existe pas le 28 mars 2027, le reveil sonne quand meme.
    val nuit = Heure(4, 2, 30, 0, true, true).apres(ZonedDateTime.of(2027, 3, 28, 0, 0, 0, 0, paris)); assertEquals(28, nuit.dayOfMonth); assertEquals(3, nuit.hour)
  }

  @Test fun androidRetientLePlusProche() {
    Reveils.regler(ctx, tout(Heure(1, 7, 0, 127, true, true), Heure(2, 6, 0, 127, false, true), Heure(3, 23, 59, 127, true, false)))
    val p = Reveils.prochain(ctx)!!; val a = shadowOf(am).scheduledAlarms; assertEquals(1, a.size); assertEquals(p.getLong("quand"), a[0].alarmClockInfo!!.triggerTime)
    Reveils.regler(ctx, tout(Heure(1, 7, 0, 127, false, true))); assertEquals(0, shadowOf(am).scheduledAlarms.size); assertNull(Reveils.prochain(ctx))
  }

  @Test fun sansAccordIlSonneQuandMeme() {
    ShadowAlarmManager.setCanScheduleExactAlarms(false); Reveils.regler(ctx, tout(Heure(1, 7, 0, 127, true, true)))
    assertNull(shadowOf(am).scheduledAlarms.single().alarmClockInfo); assertFalse(Reveils.etat(ctx).getBoolean("exact"))
  }

  @Test fun uneSeuleFoisPuisSEteint() {
    Reveils.regler(ctx, tout(Heure(5, 7, 0, 0, true, false), Heure(6, 7, 0, 127, false, true)))
    assertFalse(Reveils.sonner(ctx)); assertFalse(Reveils.lire(ctx).heures.first { it.id == 5 }.actif); assertEquals(0, shadowOf(am).scheduledAlarms.size)
  }

  @Test fun encoreDixMinutesPasseAvantLeReste() {
    Reveils.regler(ctx, tout(Heure(1, 7, 0, 127, true, true))); Reveils.encore(ctx, false)
    val p = Reveils.prochain(ctx)!!; assertTrue(p.getLong("quand") - System.currentTimeMillis() in 500000..600000); assertFalse(p.getBoolean("actu"))
    Reveil().onReceive(ctx, Intent(Reveils.SONNE)); assertEquals(1, Reveils.prochain(ctx)!!.getInt("id"))
  }

  @Test fun apresUnRedemarrage() {
    Reveils.regler(ctx, tout(Heure(1, 7, 0, 127, true, true))); shadowOf(am).scheduledAlarms.forEach { am.cancel(it.operation!!) }; assertEquals(0, shadowOf(am).scheduledAlarms.size)
    Reveil().onReceive(ctx, Intent(Intent.ACTION_LOCKED_BOOT_COMPLETED)); assertEquals(1, shadowOf(am).scheduledAlarms.size)
  }

  @Test fun reglagesBornes() {
    Reveils.regler(ctx, JSONObject("""{"heures":[{"id":1,"h":99,"m":-4,"jours":900,"actif":true},{"id":1,"h":5},"x"],"son":"../../x","langue":"zz"}"""))
    val r = Reveils.lire(ctx); assertEquals(1, r.heures.size); assertEquals(Heure(1, 23, 0, 900 and 127, true, true), r.heures[0]); assertEquals("cocorico", r.son); assertEquals("fr", r.langue)
    Reveils.regler(ctx, tout(son = "perso")); assertEquals("cocorico", Reveils.lire(ctx).son)   // pas de fichier : pas de sonnerie perso
    Reveils.perso(ctx).apply { parentFile!!.mkdirs(); writeText("x") }; Reveils.choisir(ctx, "Ma chanson"); assertEquals("perso", Reveils.lire(ctx).son); assertEquals("Ma chanson", Reveils.etat(ctx).getString("nom"))
  }

  private val t0 = java.time.Instant.parse("2027-01-04T05:55:00Z").toEpochMilli()
  private fun pod(kind: String, le: String, audio: String = "https://mubqtnqulpyehkgubhnh.supabase.co/storage/v1/object/public/podcasts/1.mp3") = JSONObject("""{"kind":"$kind","le":"$le","fr":{"title":"T $kind","topics":["a","b"],"audio":"$audio"},"en":{"title":"E","audio":"$audio"}}""")
  private fun liste(vararg p: JSONObject) = JSONObject().put("podcasts", JSONArray(p.toList()))
  @Test fun leDernierPoint() {
    val p = Point.choisir(liste(pod("evening", "2027-01-03T21:30:00+00:00"), pod("morning", "2027-01-04T06:00:00+00:00"), pod("special", "2027-01-04T05:50:00+00:00")), "fr", t0)!!
    assertEquals("Point du matin", p.quoi); assertEquals("T morning", p.titre); assertEquals(listOf("a", "b"), p.sujets)
    assertEquals("Evening brief", Point.choisir(liste(pod("evening", "2027-01-03T21:30:00+00:00")), "en", t0)!!.quoi)
    assertNull(Point.choisir(liste(pod("midday", "2027-01-03T13:00:00+00:00")), "fr", t0)); assertNull(Point.choisir(JSONObject(), "fr", t0))   // plus de 16 heures : plus de l'actu
    assertNull(Point.choisir(liste(pod("morning", "2027-01-04T06:00:00+00:00", "https://pirate.com/x.mp3")), "fr", t0)); assertNull(Point.choisir(liste(pod("morning", "hier")), "fr", t0))
  }

  private fun textes(v: ViewGroup): List<TextView> = (0 until v.childCount).flatMap { val x = v.getChildAt(it); if (x is ViewGroup) textes(x) else listOfNotNull(x as? TextView) }
  @Test fun laSonnerieEtSonEcran() {
    Reveils.regler(ctx, tout(Heure(1, 7, 0, 127, true, false)))
    val c = Robolectric.buildService(Sonnerie::class.java, Intent(ctx, Sonnerie::class.java).setAction("lancer").putExtra("actu", false)).create().startCommand(0, 1); val s = c.get()
    assertEquals(s, Sonnerie.enCours); assertEquals(Sonnerie.Phase.SONNE, s.phase); val n = shadowOf(s).lastForegroundNotification; assertNotNull(n.fullScreenIntent); assertEquals(android.app.Notification.CATEGORY_ALARM, n.category); assertEquals(2, n.actions.size)
    val e = Robolectric.buildActivity(ReveilEcran::class.java).setup().get(); val t = textes(e.findViewById(android.R.id.content)); assertFalse(e.isFinishing); assertTrue(t.any { it.text == "Cocorico !" })
    t.first { it.text == "Encore 10 minutes" }.performClick(); val i = shadowOf(e).nextStartedService; assertEquals(Sonnerie.ENCORE, i.action)
    s.onStartCommand(i, 0, 2); shadowOf(Looper.getMainLooper()).idle()
    assertNull(Sonnerie.enCours); assertTrue(e.isFinishing); assertTrue(shadowOf(s).isStoppedBySelf); assertFalse(Reveils.prochain(ctx)!!.has("id"))
  }

  @Test fun sansReseauLaSonneriePrendLeRelais() {
    val s = Robolectric.buildService(Sonnerie::class.java, Intent(ctx, Sonnerie::class.java).setAction("lancer").putExtra("actu", true)).create().startCommand(0, 1).get()
    assertEquals(Sonnerie.Phase.CHARGE, s.phase); shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(19)); assertEquals(Sonnerie.Phase.SONNE, s.phase)
    shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMinutes(13)); assertNull(Sonnerie.enCours)   // personne : il se tait tout seul
  }

  @Test fun lEcranSansSonnerieSeFerme() { assertTrue(Robolectric.buildActivity(ReveilEcran::class.java).create().get().isFinishing) }

  @Test @Config(sdk = [26, 30, 31, 33, 34]) fun surLesVieuxTelephonesAussi() {
    Reveils.regler(ctx, tout(Heure(1, 7, 0, 127, true, true))); assertEquals(1, shadowOf(am).scheduledAlarms.size); Reveils.etat(ctx)
    val s = Robolectric.buildService(Sonnerie::class.java, Intent(ctx, Sonnerie::class.java).setAction("lancer").putExtra("actu", false)).create().startCommand(0, 1).get(); Robolectric.buildActivity(ReveilEcran::class.java).setup()
    s.onStartCommand(Intent().setAction(Sonnerie.ARRETER), 0, 2); assertNull(Sonnerie.enCours)
  }
}
