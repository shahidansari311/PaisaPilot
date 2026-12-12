package expo.modules.upiautodetect

object UpiPackageRegistry {
  val watchedPackages: Set<String> = setOf(
    "com.google.android.apps.nbu.paisa.user", // Google Pay (India)
    "com.phonepe.app",                        // PhonePe
    "net.one97.paytm",                        // Paytm
    "in.org.npci.upiapp",                     // BHIM
    "com.dreamplug.androidapp",               // CRED
    "com.amazon.mShop.android.shopping",      // Amazon Pay
    "in.amazon.mShop.android.shopping",       // Amazon India
    "com.whatsapp",                           // WhatsApp Pay
    "com.csam.icici.bank.imobile",            // iMobile Pay
    "com.snapwork.hdfc",                      // HDFC Bank
    "com.sbi.lotusintouch",                   // YONO SBI
    "com.axis.mobile",                        // Axis Mobile
    "com.msf.kbank.mobile",                   // Kotak
    "com.android.mms",                        // Messages (if bank SMS alert shows)
    "com.google.android.apps.messaging"       // Google Messages
  )

  fun isWatched(packageName: String?): Boolean {
    if (packageName.isNullOrBlank()) return false
    return watchedPackages.contains(packageName)
  }
}
