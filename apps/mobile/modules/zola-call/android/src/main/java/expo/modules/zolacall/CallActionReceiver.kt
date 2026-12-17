package expo.modules.zolacall

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

// Bouton « Refuser » de la notification d'appel : coupe la sonnerie et
// prévient le serveur sans ouvrir l'app. Aucune session n'est disponible ici,
// c'est le jeton de refus de l'appel (migration 114) qui l'autorise.
class CallActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != CallNotifications.ACTION_DECLINE) return
    val callId = intent.getStringExtra(CallNotifications.EXTRA_CALL_ID) ?: return
    CallNotifications.cancel(context, callId)
    Tones.stopRingtone()

    val url = intent.getStringExtra(CallNotifications.EXTRA_DECLINE_URL)
    val apiKey = intent.getStringExtra(CallNotifications.EXTRA_API_KEY)
    val token = intent.getStringExtra(CallNotifications.EXTRA_TOKEN)
    if (url.isNullOrBlank() || apiKey.isNullOrBlank() || token.isNullOrBlank()) return
    if (!url.startsWith("https://")) return

    val pending = goAsync()
    Thread {
      var conn: HttpURLConnection? = null
      try {
        val body = JSONObject()
          .put("p_call_id", callId)
          .put("p_token", token)
          .toString()
          .toByteArray(Charsets.UTF_8)
        conn = URL(url).openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        conn.doOutput = true
        conn.setRequestProperty("Content-Type", "application/json")
        conn.setRequestProperty("apikey", apiKey)
        conn.outputStream.use { it.write(body) }
        conn.responseCode
      } catch (e: Exception) {
        // Réseau absent : l'appel finira en « manqué » à l'échéance.
      } finally {
        conn?.disconnect()
        pending.finish()
      }
    }.start()
  }
}
