package expo.modules.notificationcapture

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** 사용자가 고른 앱의 알림 중 결제·입출금처럼 보이는 것만 저장한다. 나머지는 읽자마자 버린다. */
class CaptureService : NotificationListenerService() {
  private val money = Regex("원|출금|입금|승인|결제")

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    try {
      val n = sbn ?: return
      if (n.packageName !in CaptureStore.allowed(applicationContext)) return
      if (n.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
      val x = n.notification.extras ?: return
      val title = x.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
      val text = (x.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: x.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
      val all = "$title $text"
      if (!all.any { it.isDigit() } || !money.containsMatchIn(all)) return
      CaptureStore.add(applicationContext, n.packageName, title.take(100), text.take(500), n.postTime)
    } catch (e: Exception) {
      // 알림 하나 때문에 서비스가 죽지 않게
    }
  }
}
