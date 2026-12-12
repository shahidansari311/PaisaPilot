package expo.modules.upiautodetect

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class UpiAutoDetectModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context unavailable")

  override fun definition() = ModuleDefinition {
    Name("UpiAutoDetect")

    Function("hasNotificationAccess") {
      val flat = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: ""
      val component = ComponentName(context, UpiNotificationListenerService::class.java).flattenToString()
      flat.contains(component) || flat.contains(context.packageName)
    }

    Function("openNotificationAccessSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    Function("hasOverlayPermission") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) true
      else Settings.canDrawOverlays(context)
    }

    Function("openOverlaySettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        val intent = Intent(
          Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
          Uri.parse("package:${context.packageName}")
        ).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      }
    }

    Function("isBatteryOptimizationIgnored") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) true
      else {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        pm?.isIgnoringBatteryOptimizations(context.packageName) ?: false
      }
    }

    Function("openBatteryOptimizationSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      }
    }

    Function("setConfig") { enabled: Boolean, promptMode: String ->
      UpiStagingStore.setConfig(context, enabled, promptMode)
    }

    Function("consumePendingTransactions") {
      UpiStagingStore.consumePendingTransactions(context)
    }

    Function("simulatePayment") { amount: Double, merchant: String ->
      val parsed = ParsedUpiNotification(
        amount = if (amount > 0) amount else 250.0,
        merchant = merchant.ifBlank { "Zomato" },
        categoryId = UpiNotificationParser.guessCategoryId(merchant)
      )
      UpiNotificationListenerService.dispatchPrompt(context, parsed)
    }
  }
}
