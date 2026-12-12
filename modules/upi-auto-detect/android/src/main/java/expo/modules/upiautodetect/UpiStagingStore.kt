package expo.modules.upiautodetect

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

object UpiStagingStore {
  private const val PREFS = "paisapilot_upi_auto_detect"
  private const val KEY_ENABLED = "enabled"
  private const val KEY_PROMPT_MODE = "prompt_mode"
  private const val KEY_PENDING_JSON = "pending_transactions_json"
  private const val KEY_LAST_AMT = "last_amount"
  private const val KEY_LAST_TIME = "last_time_ms"
  private const val DEDUP_WINDOW_MS = 60_000L

  @Synchronized
  fun setConfig(context: Context, enabled: Boolean, promptMode: String) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    prefs.edit()
      .putBoolean(KEY_ENABLED, enabled)
      .putString(KEY_PROMPT_MODE, if (promptMode == "notification") "notification" else "popup")
      .apply()
  }

  @Synchronized
  fun isEnabled(context: Context): Boolean {
    return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_ENABLED, false)
  }

  @Synchronized
  fun getPromptMode(context: Context): String {
    return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .getString(KEY_PROMPT_MODE, "popup") ?: "popup"
  }

  @Synchronized
  fun isDuplicateAndRecord(context: Context, amount: Double): Boolean {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val now = System.currentTimeMillis()
    val lastTime = prefs.getLong(KEY_LAST_TIME, 0L)
    val lastAmt = Double.fromBits(prefs.getLong(KEY_LAST_AMT, java.lang.Double.doubleToRawLongBits(-1.0)))
    if (now - lastTime < DEDUP_WINDOW_MS && kotlin.math.abs(lastAmt - amount) < 0.01) {
      return true
    }
    prefs.edit()
      .putLong(KEY_LAST_TIME, now)
      .putLong(KEY_LAST_AMT, java.lang.Double.doubleToRawLongBits(amount))
      .apply()
    return false
  }

  @Synchronized
  fun enqueueConfirmedTransaction(
    context: Context,
    amount: Double,
    note: String,
    categoryId: String
  ) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_PENDING_JSON, "[]") ?: "[]"
    val arr = try {
      JSONArray(raw)
    } catch (_: Exception) {
      JSONArray()
    }

    val obj = JSONObject().apply {
      put("id", "tx-upi-${System.currentTimeMillis()}-${UUID.randomUUID().toString().take(6)}")
      put("amount", amount)
      put("note", note.trim().ifEmpty { "UPI Payment" })
      put("categoryId", categoryId.ifEmpty { "cat-other-exp" })
      put("timestampMs", System.currentTimeMillis())
    }
    arr.put(obj)
    prefs.edit().putString(KEY_PENDING_JSON, arr.toString()).apply()
  }

  @Synchronized
  fun consumePendingTransactions(context: Context): String {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_PENDING_JSON, "[]") ?: "[]"
    prefs.edit().putString(KEY_PENDING_JSON, "[]").apply()
    return raw
  }
}
