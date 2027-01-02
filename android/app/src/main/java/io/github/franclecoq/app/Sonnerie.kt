package io.github.franclecoq.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import kotlin.concurrent.thread

/**
 * Le reveil qui sonne. Avec l'actu : un cocorico pendant le chargement, le dernier point, puis la sonnerie si personne n'a rien touche.
 * Pas de reseau, pas de point recent, fichier abime : la sonnerie tout de suite. Une sonnerie choisie qui ne se lit plus laisse la place au cocorico.
 */
class Sonnerie : Service() {
  enum class Phase { CHARGE, ACTU, SONNE }
  var phase = Phase.CHARGE; private set
  var point: Point? = null; private set
  var debout = false; private set
  private var actu = true
  private lateinit var regles: Reveils.Reglages
  private val main = Handler(Looper.getMainLooper())
  private var lecteur: MediaPlayer? = null
  private var focus: AudioFocusRequest? = null
  private var tour = 0
  private var cocoFini = false
  private var chargeFinie = false

  override fun onBind(i: Intent?) = null

  override fun onStartCommand(i: Intent?, drapeaux: Int, n: Int): Int {
    when (i?.action) {
      ARRETER -> finir()
      ENCORE -> { if (enCours === this) Reveils.encore(this, actu); finir() }
      DEBOUT -> if (enCours === this) { debout = true; if (phase == Phase.SONNE) finir() else dire() } else finir()
      LANCER -> commencer(i.getBooleanExtra("actu", true))
      else -> finir()
    }
    return START_NOT_STICKY
  }

  private fun commencer(avecActu: Boolean) {
    regles = Reveils.lire(this); actu = avecActu; debout = false; point = null; phase = if (actu) Phase.CHARGE else Phase.SONNE; enCours = this
    try { ServiceCompat.startForeground(this, NOTE, note(), if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0) }
    catch (_: RuntimeException) { secours(this, regles.langue); finir(); return }
    val a = getSystemService(AudioManager::class.java)
    focus?.let { a.abandonAudioFocusRequest(it) }
    focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(SONS).build().also { a.requestAudioFocus(it) }
    if (actu) charger() else sonner()
    dire()
  }

  private fun charger() {
    val t = ++tour; cocoFini = false; chargeFinie = false
    jouer(listOf(asset("cocorico")), false, .25f, 1500) { cocoFini = true; suite() }
    val langue = regles.langue; val dossier = Reveils.protege(this).cacheDir
    thread { val p = Point.charger(dossier, langue); main.post { if (t == tour && phase == Phase.CHARGE) { point = p; chargeFinie = true; suite() } } }
    main.postDelayed({ if (t == tour && phase == Phase.CHARGE) { chargeFinie = true; cocoFini = true; suite() } }, ATTENTE)
  }

  private fun suite() {
    if (phase != Phase.CHARGE || !chargeFinie) return
    val p = point ?: return sonner()
    if (!cocoFini) return
    phase = Phase.ACTU; rafraichir()
    jouer(listOf { it.setDataSource(p.fichier!!.path) }, false, .35f, 6000, { sonner() }) { if (debout) finir() else sonner() }
  }

  private fun sonner() {
    val t = ++tour; phase = Phase.SONNE; rafraichir()
    val choisie: (MediaPlayer) -> Unit = if (regles.son == "perso") ({ it.setDataSource(Reveils.perso(this).path) }) else asset(regles.son)
    val telephone: (MediaPlayer) -> Unit = { it.setDataSource(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)) }
    jouer(listOf(choisie, asset("cocorico"), telephone), true, .12f, 25000)
    if (regles.vibre) vibreur()?.vibrate(VibrationEffect.createWaveform(longArrayOf(800, 500, 700, 500, 1400), 0), SONS)
    main.postDelayed({ if (t == tour) finir() }, DUREE)
  }

  private fun asset(nom: String): (MediaPlayer) -> Unit = { p -> assets.openFd("sons/$nom.mp3").use { p.setDataSource(it.fileDescriptor, it.startOffset, it.length) } }

  /** Joue la premiere source qui se lit, du plus doux au plus fort. [rate] : aucune ne se lit. */
  private fun jouer(sources: List<(MediaPlayer) -> Unit>, boucle: Boolean, depuis: Float, montee: Long, rate: () -> Unit = {}, fin: () -> Unit = {}) {
    lecteur?.release(); lecteur = null
    if (sources.isEmpty()) return rate()
    val p = MediaPlayer(); lecteur = p; val autre = { if (lecteur === p) jouer(sources.drop(1), boucle, depuis, montee, rate, fin) }
    try {
      p.setAudioAttributes(SONS); p.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK); sources[0](p); p.isLooping = boucle
      p.setOnPreparedListener { if (lecteur === p) { monter(p, depuis, montee, SystemClock.uptimeMillis()); p.start() } }
      p.setOnCompletionListener { if (lecteur === p) fin() }
      p.setOnErrorListener { _, _, _ -> main.post { autre() }; true }
      p.prepareAsync()
    } catch (_: Exception) { main.post { autre() } }
  }

  // Au telephone, le reveil reste discret.
  private fun monter(p: MediaPlayer, depuis: Float, montee: Long, debut: Long) {
    if (lecteur !== p) return
    val k = (SystemClock.uptimeMillis() - debut).toFloat() / montee; val appel = getSystemService(AudioManager::class.java).mode in listOf(AudioManager.MODE_IN_CALL, AudioManager.MODE_IN_COMMUNICATION)
    val v = if (appel) .06f else (depuis + (1 - depuis) * k).coerceAtMost(1f)
    try { p.setVolume(v, v) } catch (_: IllegalStateException) { return }
    main.postDelayed({ monter(p, depuis, montee, debut) }, if (k < 1) 250 else 2000)
  }

  private fun vibreur(): Vibrator? = (if (Build.VERSION.SDK_INT >= 31) getSystemService(VibratorManager::class.java)?.defaultVibrator else @Suppress("DEPRECATION") getSystemService(Vibrator::class.java))?.takeIf { it.hasVibrator() }

  private fun finir() {
    tour++; main.removeCallbacksAndMessages(null); lecteur?.release(); lecteur = null
    vibreur()?.cancel(); focus?.let { getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it) }; focus = null
    if (enCours === this) enCours = null
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE); stopSelf(); dire(); verrou(this, false)
  }
  override fun onDestroy() { if (enCours === this) finir(); super.onDestroy() }

  private fun dire() { ecran?.invoke() }
  private fun rafraichir() { getSystemService(NotificationManager::class.java).notify(NOTE, note()); dire() }

  private fun note() = base(this, CANAL, regles.langue, point?.takeIf { phase == Phase.ACTU }?.let { it.quoi + " : " + it.titre } ?: if (regles.langue == "en") "Time to get up!" else "Debout, c’est l’heure !")
    .addAction(0, if (regles.langue == "en") "10 more min" else "Encore 10 min", geste(this, ENCORE, 4)).addAction(0, if (regles.langue == "en") "Stop" else "Arrêter", geste(this, ARRETER, 5))
    .setOngoing(true).setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE).build()

  companion object {
    private const val LANCER = "lancer"
    const val ARRETER = "arreter"
    const val ENCORE = "encore"
    const val DEBOUT = "debout"
    private const val CANAL = "reveil"
    private const val CANAL_SECOURS = "reveil_secours"
    private const val NOTE = 7
    private const val ATTENTE = 18000L        // au-dela, le reseau est trop lent : la sonnerie
    private const val DUREE = 12 * 60000L     // personne : on ne sonne pas toute la journee
    private val SONS: AudioAttributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()

    /** La sonnerie en cours, pour l'ecran de reveil (meme fil, meme processus). */
    var enCours: Sonnerie? = null; private set
    var ecran: (() -> Unit)? = null

    private var garde: PowerManager.WakeLock? = null
    private fun verrou(ctx: Context, oui: Boolean) {
      if (oui) { if (garde == null) garde = ctx.applicationContext.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "francis:reveil").apply { setReferenceCounted(false) }; garde?.acquire(DUREE + 300000) }
      else garde?.takeIf { it.isHeld }?.release()
    }

    fun lancer(ctx: Context, actu: Boolean) {
      verrou(ctx, true)
      try { ctx.startForegroundService(Intent(ctx, Sonnerie::class.java).setAction(LANCER).putExtra("actu", actu)) }
      catch (_: RuntimeException) { secours(ctx, Reveils.lire(ctx).langue); verrou(ctx, false) }   // Android refuse le service : sa propre sonnerie, par une notification
    }

    fun geste(ctx: Context, action: String, n: Int): PendingIntent = PendingIntent.getService(ctx, n, Intent(ctx, Sonnerie::class.java).setAction(action), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun canal(ctx: Context, id: String, en: Boolean) {
      val c = NotificationChannel(id, if (en) "Alarm" else "Réveil", NotificationManager.IMPORTANCE_HIGH); c.lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
      if (id == CANAL) { c.setSound(null, null); c.enableVibration(false) } else c.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: Uri.EMPTY, SONS)
      ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(c)
    }

    private fun base(ctx: Context, canal: String, langue: String, texte: String): NotificationCompat.Builder {
      canal(ctx, canal, langue == "en")
      val ouvrir = PendingIntent.getActivity(ctx, 3, Intent(ctx, ReveilEcran::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      return NotificationCompat.Builder(ctx, canal).setSmallIcon(R.drawable.ic_coq).setColor(ctx.getColor(R.color.prune)).setContentTitle("⏰ " + Reveils.heure(System.currentTimeMillis())).setContentText(texte)
        .setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_MAX).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setContentIntent(ouvrir).setFullScreenIntent(ouvrir, true)
    }

    private fun secours(ctx: Context, langue: String) = try { ctx.getSystemService(NotificationManager::class.java).notify(NOTE + 1, base(ctx, CANAL_SECOURS, langue, if (langue == "en") "Time to get up!" else "Debout, c’est l’heure !").setAutoCancel(true).build()) } catch (_: SecurityException) { }
  }
}
