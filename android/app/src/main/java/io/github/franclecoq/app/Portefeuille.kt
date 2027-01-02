package io.github.franclecoq.app

import android.net.Uri
import androidx.activity.ComponentActivity
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import com.solana.mobilewalletadapter.clientlib.ConnectionIdentity
import com.solana.mobilewalletadapter.clientlib.MobileWalletAdapter
import com.solana.mobilewalletadapter.clientlib.Solana
import com.solana.mobilewalletadapter.clientlib.TransactionResult
import org.json.JSONObject
import java.math.BigInteger

/** Demande au wallet Solana du telephone son adresse publique. Ni signature, ni transaction : le code n'en contient aucune. */
class Portefeuille(act: ComponentActivity) {
  private val envoi = ActivityResultSender(act)
  private fun adaptateur() = MobileWalletAdapter(ConnectionIdentity(Uri.parse("https://franclecoq.github.io"), Uri.parse("img/icone.png"), "Le Coq Français")).apply { blockchain = Solana.Mainnet }

  suspend fun adresse(): JSONObject = try {
    when (val r = adaptateur().connect(envoi)) {
      is TransactionResult.Success -> r.authResult.accounts.firstOrNull()?.publicKey?.let { JSONObject().put("adresse", base58(it)) } ?: erreur("refus")
      is TransactionResult.NoWalletFound -> erreur("aucun")
      is TransactionResult.Failure -> erreur("refus")
    }
  } catch (_: Exception) { erreur("refus") }

  private fun erreur(e: String) = JSONObject().put("erreur", e)

  companion object {
    private const val LETTRES = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
    fun base58(b: ByteArray): String {
      val s = StringBuilder(); var n = BigInteger(1, b); val base = BigInteger.valueOf(58)
      while (n.signum() > 0) { val (q, r) = n.divideAndRemainder(base); s.append(LETTRES[r.toInt()]); n = q }
      for (x in b) if (x.toInt() == 0) s.append('1') else break
      return s.reverse().toString()
    }
  }
}
