package expo.modules.upiautodetect

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import androidx.core.app.RemoteInput

class UpiNotificationListenerService : NotificationListenerService() {
  companion object {
    private const val CHANNEL_ID = "paisapilot_upi_detect"

    fun dispatchPrompt(context: Context, parsed: ParsedUpiNotification) {
      val mode = UpiStagingStore.getPromptMode(context)
      val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)

      if (mode == "popup" && canOverlay) {
        val popupIntent = Intent(context, UpiPopupActivity::class.java).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION or Intent.FLAG_ACTIVITY_CLEAR_TOP
          putExtra(UpiPopupActivity.EXTRA_AMOUNT, parsed.amount)
          putExtra(UpiPopupActivity.EXTRA_MERCHANT, parsed.merchant)
          putExtra(UpiPopupActivity.EXTRA_CATEGORY_ID, parsed.categoryId)
        }
        try {
          context.startActivity(popupIntent)
          return
        } catch (_: Exception) {
          // Fall back to heads-up notification if background activity start is restricted
        }
      }

      showHeadsUpNotification(context, parsed)
    }

    private fun showHeadsUpNotification(context: Context, parsed: ParsedUpiNotification) {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
          CHANNEL_ID,
          "UPI Payment Detection",
          NotificationManager.IMPORTANCE_HIGH
        ).apply {
          description = "Quick prompts to log detected UPI payments"
        }
        nm.createNotificationChannel(channel)
      }

      val notifId = (System.currentTimeMillis() % 100_000).toInt() + 1000
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE

      val popupTapIntent = Intent(context, UpiPopupActivity::class.java).apply {
        this.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        putExtra(UpiPopupActivity.EXTRA_AMOUNT, parsed.amount)
        putExtra(UpiPopupActivity.EXTRA_MERCHANT, parsed.merchant)
        putExtra(UpiPopupActivity.EXTRA_CATEGORY_ID, parsed.categoryId)
      }
      val contentPi = PendingIntent.getActivity(context, notifId, popupTapIntent, flags)

      val saveIntent = Intent(context, UpiNotificationActionReceiver::class.java).apply {
        action = UpiNotificationActionReceiver.ACTION_SAVE
        putExtra(UpiNotificationActionReceiver.EXTRA_NOTIF_ID, notifId)
        putExtra(UpiNotificationActionReceiver.EXTRA_AMOUNT, parsed.amount)
        putExtra(UpiNotificationActionReceiver.EXTRA_MERCHANT, parsed.merchant)
        putExtra(UpiNotificationActionReceiver.EXTRA_CATEGORY_ID, parsed.categoryId)
      }
      val savePi = PendingIntent.getBroadcast(context, notifId + 1, saveIntent, flags)

      val replyIntent = Intent(context, UpiNotificationActionReceiver::class.java).apply {
        action = UpiNotificationActionReceiver.ACTION_REPLY_NOTE
        putExtra(UpiNotificationActionReceiver.EXTRA_NOTIF_ID, notifId)
        putExtra(UpiNotificationActionReceiver.EXTRA_AMOUNT, parsed.amount)
        putExtra(UpiNotificationActionReceiver.EXTRA_MERCHANT, parsed.merchant)
        putExtra(UpiNotificationActionReceiver.EXTRA_CATEGORY_ID, parsed.categoryId)
      }
      val replyPi = PendingIntent.getBroadcast(context, notifId + 2, replyIntent, flags)
      val remoteInput = RemoteInput.Builder(UpiNotificationActionReceiver.KEY_TEXT_REPLY)
        .setLabel("What was this for?")
        .build()
      val replyAction = NotificationCompat.Action.Builder(
        android.R.drawable.ic_menu_edit,
        "Add Note & Save",
        replyPi
      ).addRemoteInput(remoteInput).build()

      val ignoreIntent = Intent(context, UpiNotificationActionReceiver::class.java).apply {
        action = UpiNotificationActionReceiver.ACTION_IGNORE
        putExtra(UpiNotificationActionReceiver.EXTRA_NOTIF_ID, notifId)
      }
      val ignorePi = PendingIntent.getBroadcast(context, notifId + 3, ignoreIntent, flags)

      val notif = NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(android.R.drawable.ic_input_add)
        .setContentTitle("Paid ₹${parsed.amount.toInt()} to ${parsed.merchant}?")
        .setContentText("Tap to categorize or quick-save into PaisaPilot")
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .setContentIntent(contentPi)
        .addAction(android.R.drawable.ic_menu_save, "Save", savePi)
        .addAction(replyAction)
        .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Ignore", ignorePi)
        .build()

      nm.notify(notifId, notif)
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    if (!UpiStagingStore.isEnabled(this)) return
    if (!UpiPackageRegistry.isWatched(sbn.packageName)) return

    val extras = sbn.notification?.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
    val text = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
      ?: extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
      ?: ""

    val parsed = UpiNotificationParser.parse(title, text) ?: return
    if (UpiStagingStore.isDuplicateAndRecord(this, parsed.amount)) return

    dispatchPrompt(this, parsed)
  }
}
