package io.github.franclecoq.app

import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import java.io.File
import java.io.IOException
import kotlin.concurrent.thread

/** La sonnerie choisie par l'utilisateur. Elle est copiee dans l'appli : elle sonne meme si le fichier d'origine est efface ou deplace. */
object MaSonnerie {
  private const val TAILLE_MAX = 25_000_000L

  fun telephone(titre: String): Intent = Intent(RingtoneManager.ACTION_RINGTONE_PICKER).putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM or RingtoneManager.TYPE_RINGTONE)
    .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false).putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, false).putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, titre)
  fun fichier(): Intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*")

  @Suppress("DEPRECATION")
  fun choisie(r: Intent?): Uri? = r?.data ?: r?.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI)

  /** [suite] recoit vrai si la sonnerie est copiee et se lit vraiment. */
  fun copier(ctx: Context, u: Uri, suite: (Boolean) -> Unit) { val app = ctx.applicationContext; thread { val ok = essayer(app, u); Handler(Looper.getMainLooper()).post { suite(ok) } } }

  private fun essayer(ctx: Context, u: Uri): Boolean {
    val but = Reveils.perso(ctx); val neuf = File(but.path + ".neuf")
    try {
      but.parentFile?.mkdirs()
      val entree = ctx.contentResolver.openInputStream(u) ?: return false
      entree.use { e -> neuf.outputStream().use { s -> val t = ByteArray(65536); var total = 0L; while (true) { val n = e.read(t); if (n < 0) break; total += n; if (total > TAILLE_MAX) return false; s.write(t, 0, n) } } }
      val p = MediaPlayer()
      try { p.setDataSource(neuf.path); p.prepare() } finally { p.release() }
      if (!neuf.renameTo(but)) return false
      Reveils.choisir(ctx, nom(ctx, u)); return true
    } catch (_: IOException) { return false } catch (_: RuntimeException) { return false } finally { neuf.delete() }
  }

  private fun nom(ctx: Context, u: Uri): String {
    val n = try { ctx.contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } } catch (_: RuntimeException) { null }
    return (n ?: try { RingtoneManager.getRingtone(ctx, u)?.getTitle(ctx) } catch (_: RuntimeException) { null } ?: "♪").substringBeforeLast('.').ifBlank { "♪" }
  }
}
