package expo.modules.zolacall

import android.app.Activity
import android.os.Build
import android.view.WindowManager

// L'écran d'appel s'affiche par-dessus l'écran verrouillé et allume l'écran,
// le temps de l'appel seulement.
object LockScreen {
  fun apply(activity: Activity, show: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      activity.setShowWhenLocked(show)
      activity.setTurnScreenOn(show)
    } else {
      @Suppress("DEPRECATION")
      val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      if (show) activity.window.addFlags(flags) else activity.window.clearFlags(flags)
    }
  }
}
