package expo.modules.zolacall

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import androidx.core.graphics.drawable.IconCompat
import java.net.HttpURLConnection
import java.net.URL

// Appel entrant affiché comme un vrai appel : canal « Appels » qui sonne avec
// la sonnerie du téléphone, en boucle (FLAG_INSISTENT) jusqu'à la réponse,
// au refus, à l'annulation ou à la fin du délai ; plein écran sur l'écran
// verrouillé ; style d'appel Android (Répondre / Refuser).
object CallNotifications {
  const val CHANNEL_ID = "zola_calls"
  const val ACTION_DECLINE = "expo.modules.zolacall.DECLINE"
  const val EXTRA_CALL_ID = "callId"
  const val EXTRA_DECLINE_URL = "declineUrl"
  const val EXTRA_API_KEY = "apiKey"
  const val EXTRA_TOKEN = "declineToken"

  private val VIBRATION = longArrayOf(0, 900, 1100)

  fun notificationId(callId: String): Int = "zola-call:$callId".hashCode()

  private fun manager(context: Context): NotificationManager =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun ringtoneUri(): Uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = manager(context)
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "Appels", NotificationManager.IMPORTANCE_HIGH)
    channel.description = "Appels audio et vidéo entrants"
    channel.setSound(
      ringtoneUri(),
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
    )
    channel.enableVibration(true)
    channel.vibrationPattern = VIBRATION
    channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    nm.createNotificationChannel(channel)
  }

  // Lien vers l'écran d'appel de l'app ; answer=1 décroche dès l'ouverture.
  fun callIntent(context: Context, callId: String, answer: Boolean): Intent {
    val uri = Uri.parse("zola://call/" + Uri.encode(callId) + if (answer) "?answer=1" else "")
    return Intent(Intent.ACTION_VIEW, uri)
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
  }

  fun isCallUri(uri: Uri?): Boolean =
    uri != null && uri.scheme == "zola" && uri.host == "call"

  fun show(context: Context, options: IncomingCallOptions) {
    ensureChannel(context)
    val callId = options.callId
    val id = notificationId(callId)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    val fullScreen = PendingIntent.getActivity(context, id, callIntent(context, callId, false), flags)
    val answer = PendingIntent.getActivity(context, id + 1, callIntent(context, callId, true), flags)
    val declineIntent = Intent(context, CallActionReceiver::class.java)
      .setAction(ACTION_DECLINE)
      .putExtra(EXTRA_CALL_ID, callId)
      .putExtra(EXTRA_DECLINE_URL, options.declineUrl)
      .putExtra(EXTRA_API_KEY, options.apiKey)
      .putExtra(EXTRA_TOKEN, options.declineToken)
    val decline = PendingIntent.getBroadcast(context, id + 2, declineIntent, flags)

    val name = options.callerName.ifBlank { "Quelqu’un" }
    val personBuilder = Person.Builder().setName(name).setImportant(true)
    loadAvatar(options.avatarUrl)?.let { personBuilder.setIcon(IconCompat.createWithBitmap(it)) }
    val person = personBuilder.build()

    val text = if (options.video) "Appel vidéo entrant · Zola" else "Appel audio entrant · Zola"
    val builder = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.sym_call_incoming)
      .setColor(0xFFFD267A.toInt())
      .setContentTitle(name)
      .setContentText(text)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setOnlyAlertOnce(false)
      .setContentIntent(fullScreen)
      .setFullScreenIntent(fullScreen, true)
      .setTimeoutAfter(options.timeoutMs.coerceIn(5_000L, 60_000L))
      .setSound(ringtoneUri(), AudioManager.STREAM_RING)
      .setVibrate(VIBRATION)
      .addPerson(person)

    val notification = try {
      builder
        .setStyle(NotificationCompat.CallStyle.forIncomingCall(person, decline, answer))
        .build()
    } catch (e: Exception) {
      // Style d'appel refusé par le système : simples boutons.
      NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.sym_call_incoming)
        .setColor(0xFFFD267A.toInt())
        .setContentTitle(name)
        .setContentText(text)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_CALL)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setContentIntent(fullScreen)
        .setFullScreenIntent(fullScreen, true)
        .setTimeoutAfter(options.timeoutMs.coerceIn(5_000L, 60_000L))
        .setSound(ringtoneUri(), AudioManager.STREAM_RING)
        .setVibrate(VIBRATION)
        .addAction(0, "Refuser", decline)
        .addAction(0, "Répondre", answer)
        .build()
    }
    // La sonnerie se répète jusqu'à ce que la notification disparaisse.
    notification.flags = notification.flags or Notification.FLAG_INSISTENT

    try {
      manager(context).notify(id, notification)
    } catch (e: SecurityException) {
      // Notifications refusées par l'utilisateur : rien à afficher.
    }
  }

  fun cancel(context: Context, callId: String) {
    manager(context).cancel(notificationId(callId))
  }

  fun canUseFullScreenIntent(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < 34) return true
    return manager(context).canUseFullScreenIntent()
  }

  // Photo de l'appelant, ronde. Courte attente : sans photo, l'appel s'affiche
  // quand même.
  private fun loadAvatar(url: String?): Bitmap? {
    if (url.isNullOrBlank() || !url.startsWith("https://")) return null
    var conn: HttpURLConnection? = null
    return try {
      conn = URL(url).openConnection() as HttpURLConnection
      conn.connectTimeout = 2500
      conn.readTimeout = 2500
      val bytes = conn.inputStream.use { it.readBytes() }
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
      var sample = 1
      while (minOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= 256) sample *= 2
      val opts = BitmapFactory.Options().apply { inSampleSize = sample }
      val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts) ?: return null
      circle(bitmap)
    } catch (e: Exception) {
      null
    } finally {
      conn?.disconnect()
    }
  }

  private fun circle(src: Bitmap): Bitmap {
    val size = minOf(src.width, src.height, 256)
    val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    canvas.drawCircle(size / 2f, size / 2f, size / 2f, paint)
    paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN)
    val side = minOf(src.width, src.height)
    val left = (src.width - side) / 2
    val top = (src.height - side) / 2
    canvas.drawBitmap(src, Rect(left, top, left + side, top + side), Rect(0, 0, size, size), paint)
    return out
  }
}
