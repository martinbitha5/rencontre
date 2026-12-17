package expo.modules.zolacall

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class IncomingCallOptions : Record {
  @Field var callId: String = ""
  @Field var callerName: String = ""
  @Field var video: Boolean = false
  @Field var avatarUrl: String? = null
  @Field var declineUrl: String? = null
  @Field var apiKey: String? = null
  @Field var declineToken: String? = null
  @Field var timeoutMs: Long = 45_000L
}

class ZolaCallModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context indisponible" }

  override fun definition() = ModuleDefinition {
    Name("ZolaCall")

    // Exécutée hors du fil principal : la photo de l'appelant se télécharge ici.
    AsyncFunction("showIncomingCall") { options: IncomingCallOptions ->
      if (options.callId.isBlank()) return@AsyncFunction false
      CallNotifications.show(context, options)
      true
    }

    Function("cancelIncomingCall") { callId: String ->
      CallNotifications.cancel(context, callId)
    }

    Function("startRingback") { Tones.startRingback() }
    Function("stopRingback") { Tones.stopRingback() }
    Function("playEndTone") { busy: Boolean -> Tones.playEndTone(busy) }
    Function("startRingtone") { Tones.startRingtone(context) }
    Function("stopRingtone") { Tones.stopRingtone() }

    Function("setShowOnLockScreen") { show: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread { LockScreen.apply(activity, show) }
    }

    Function("canUseFullScreenIntent") { CallNotifications.canUseFullScreenIntent(context) }

    Function("openFullScreenIntentSettings") {
      val intent = if (Build.VERSION.SDK_INT >= 34) {
        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + context.packageName))
      } else {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(intent)
      } catch (e: Exception) {
      }
    }
  }
}
