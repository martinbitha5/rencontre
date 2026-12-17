package expo.modules.zolacall

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.lang.ref.WeakReference

class ZolaCallPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> {
    return listOf(CallActivityListener())
  }
}

// Ouverture par l'écran plein ou le bouton Répondre (lien zola://call/…) :
// l'activité passe au-dessus de l'écran verrouillé avant même que le
// JavaScript ait démarré.
class CallActivityListener : ReactActivityLifecycleListener {
  private var activityRef: WeakReference<Activity>? = null

  override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
    if (activity == null) return
    activityRef = WeakReference(activity)
    if (CallNotifications.isCallUri(activity.intent?.data)) LockScreen.apply(activity, true)
  }

  override fun onResume(activity: Activity?) {
    if (activity != null) activityRef = WeakReference(activity)
  }

  override fun onNewIntent(intent: Intent?): Boolean {
    if (CallNotifications.isCallUri(intent?.data)) {
      activityRef?.get()?.let { a -> a.runOnUiThread { LockScreen.apply(a, true) } }
    }
    return false
  }
}
