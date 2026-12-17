package expo.modules.zolacall

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Handler
import android.os.Looper

// Sons d'appel :
// - tonalité de retour d'appel (« tuuu… tuuu… ») chez l'appelant, sur le flux
//   d'appel vocal : elle suit l'écouteur ou le haut-parleur choisi par Agora ;
// - tonalité de fin (occupé) quand l'appel est refusé ou sans réponse ;
// - sonnerie du téléphone chez l'appelé quand l'écran d'appel est ouvert.
object Tones {
  private val main = Handler(Looper.getMainLooper())
  private var ringback: ToneGenerator? = null
  private var ringtone: Ringtone? = null
  private var replay: Runnable? = null

  @Synchronized
  fun startRingback() {
    stopRingback()
    try {
      val tone = ToneGenerator(AudioManager.STREAM_VOICE_CALL, 70)
      tone.startTone(ToneGenerator.TONE_SUP_RINGTONE)
      ringback = tone
    } catch (e: RuntimeException) {
      ringback = null
    }
  }

  @Synchronized
  fun stopRingback() {
    ringback?.let {
      try {
        it.stopTone()
        it.release()
      } catch (e: RuntimeException) {
      }
    }
    ringback = null
  }

  fun playEndTone(busy: Boolean) {
    try {
      val tone = ToneGenerator(AudioManager.STREAM_VOICE_CALL, 60)
      val duration = if (busy) 1500 else 400
      tone.startTone(if (busy) ToneGenerator.TONE_SUP_BUSY else ToneGenerator.TONE_PROP_PROMPT, duration)
      main.postDelayed({
        try {
          tone.release()
        } catch (e: RuntimeException) {
        }
      }, duration + 200L)
    } catch (e: RuntimeException) {
    }
  }

  @Synchronized
  fun startRingtone(context: Context) {
    stopRingtone()
    val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    // Mode silencieux ou vibreur : pas de son (la vibration reste côté app).
    if (audio.ringerMode != AudioManager.RINGER_MODE_NORMAL) return
    val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE) ?: return
    val r = RingtoneManager.getRingtone(context.applicationContext, uri) ?: return
    r.audioAttributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      r.isLooping = true
    } else {
      val loop = object : Runnable {
        override fun run() {
          val current = ringtone ?: return
          if (!current.isPlaying) current.play()
          main.postDelayed(this, 1000)
        }
      }
      replay = loop
      main.postDelayed(loop, 1000)
    }
    try {
      r.play()
      ringtone = r
    } catch (e: RuntimeException) {
      ringtone = null
    }
  }

  @Synchronized
  fun stopRingtone() {
    replay?.let { main.removeCallbacks(it) }
    replay = null
    ringtone?.let {
      try {
        it.stop()
      } catch (e: RuntimeException) {
      }
    }
    ringtone = null
  }
}
