package expo.modules.notificationcapture

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NotificationCaptureModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("NotificationCapture")

    Function("isAccessGranted") {
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners").orEmpty()
      val me = ComponentName(context, CaptureService::class.java)
      enabled.split(':').any { ComponentName.unflattenFromString(it) == me }
    }

    Function("openAccessSettings") {
      context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    AsyncFunction("listApps") {
      val pm = context.packageManager
      val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      pm.queryIntentActivities(main, 0)
        .map { mapOf("pkg" to it.activityInfo.packageName, "label" to it.loadLabel(pm).toString()) }
        .filter { it["pkg"] != context.packageName }
        .distinctBy { it["pkg"] }
    }

    Function("getAllowed") { CaptureStore.allowed(context) }
    Function("setAllowed") { packages: List<String> -> CaptureStore.setAllowed(context, packages) }
    AsyncFunction("getPending") { CaptureStore.items(context) }
    AsyncFunction("remove") { ids: List<String> -> CaptureStore.remove(context, ids) }
  }
}
