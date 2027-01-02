package io.github.franclecoq.app

import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/** Tant qu'un podcast joue, l'appli reste eveillee : il continue ecran eteint ou dans une autre appli. Le son, lui, vient de la page. */
class Ecoute : Service() {
  override fun onBind(i: Intent?) = null
  override fun onStartCommand(i: Intent?, drapeaux: Int, n: Int): Int {
    if (i?.action != JOUE) { if (i?.action == TAIRE) taire?.invoke(); ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE); stopSelf(); return START_NOT_STICKY }
    val en = i.getBooleanExtra("en", false)
    getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("ecoute", if (en) "Podcast playing" else "Podcast en lecture", NotificationManager.IMPORTANCE_LOW))
    val ouvrir = PendingIntent.getActivity(this, 11, Intent(this, Accueil::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val arreter = PendingIntent.getService(this, 12, Intent(this, Ecoute::class.java).setAction(TAIRE), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val note = NotificationCompat.Builder(this, "ecoute").setSmallIcon(R.drawable.ic_coq).setColor(getColor(R.color.prune)).setContentTitle(i.getStringExtra("titre")).setContentText("Le Coq Français").setContentIntent(ouvrir).setOngoing(true).setSilent(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).addAction(0, if (en) "Stop" else "Arrêter", arreter).build()
    try { ServiceCompat.startForeground(this, 9, note, if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0) } catch (_: RuntimeException) { stopSelf() }
    return START_NOT_STICKY
  }
  // L'appli est fermee depuis la liste des applis recentes : le son s'arrete avec elle.
  override fun onTaskRemoved(i: Intent?) { taire?.invoke(); stopSelf() }

  companion object {
    private const val JOUE = "joue"
    private const val TAIRE = "taire"
    var taire: (() -> Unit)? = null
    fun dire(act: Activity, joue: Boolean, titre: String, en: Boolean) {
      try { act.startService(Intent(act, Ecoute::class.java).setAction(if (joue) JOUE else "fini").putExtra("titre", titre.take(120)).putExtra("en", en)) }
      catch (_: RuntimeException) { if (!joue) (act as Context).stopService(Intent(act, Ecoute::class.java)) }
    }
  }
}
