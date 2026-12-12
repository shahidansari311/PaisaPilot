package expo.modules.upiautodetect

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.core.app.RemoteInput

class UpiNotificationActionReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION_SAVE = "expo.modules.upiautodetect.ACTION_SAVE"
    const val ACTION_IGNORE = "expo.modules.upiautodetect.ACTION_IGNORE"
    const val ACTION_REPLY_NOTE = "expo.modules.upiautodetect.ACTION_REPLY_NOTE"
    const val KEY_TEXT_REPLY = "key_text_reply"
    const val EXTRA_NOTIF_ID = "extra_notif_id"
    const val EXTRA_AMOUNT = "extra_amount"
    const val EXTRA_MERCHANT = "extra_merchant"
    const val EXTRA_CATEGORY_ID = "extra_category_id"
  }

  override fun onReceive(context: Context, intent: Intent) {
    val notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 0)
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    if (notifId != 0) nm?.cancel(notifId)

    when (intent.action) {
      ACTION_SAVE -> {
        val amount = intent.getDoubleExtra(EXTRA_AMOUNT, 0.0)
        val merchant = intent.getStringExtra(EXTRA_MERCHANT) ?: "UPI Payment"
        val categoryId = intent.getStringExtra(EXTRA_CATEGORY_ID) ?: "cat-other-exp"
        if (amount > 0) {
          UpiStagingStore.enqueueConfirmedTransaction(context, amount, merchant, categoryId)
          Toast.makeText(context, "Saved ₹${amount.toInt()} ($merchant)", Toast.LENGTH_SHORT).show()
        }
      }
      ACTION_REPLY_NOTE -> {
        val remoteInput = RemoteInput.getResultsFromIntent(intent)
        val noteReply = remoteInput?.getCharSequence(KEY_TEXT_REPLY)?.toString()?.trim()
        val amount = intent.getDoubleExtra(EXTRA_AMOUNT, 0.0)
        val merchant = intent.getStringExtra(EXTRA_MERCHANT) ?: "UPI Payment"
        val finalNote = if (!noteReply.isNullOrEmpty()) noteReply else merchant
        val categoryId = UpiNotificationParser.guessCategoryId(finalNote)
        if (amount > 0) {
          UpiStagingStore.enqueueConfirmedTransaction(context, amount, finalNote, categoryId)
          Toast.makeText(context, "Saved ₹${amount.toInt()} ($finalNote)", Toast.LENGTH_SHORT).show()
        }
      }
      ACTION_IGNORE -> {
        // Dismissed cleanly
      }
    }
  }
}
