package expo.modules.upiautodetect

import java.util.Locale

data class ParsedUpiNotification(
  val amount: Double,
  val merchant: String,
  val categoryId: String
)

object UpiNotificationParser {
  private val amountRegex = Regex("(?:₹|Rs\\.?|INR)\\s*([\\d,]+(?:\\.\\d{1,2})?)", RegexOption.IGNORE_CASE)
  private val ignoreCreditOrOtpRegex = Regex(
    "\\b(credited|received|refund|cashback|otp|verification code|collect request|requested money|has requested|declined|failed)\\b",
    RegexOption.IGNORE_CASE
  )
  private val debitSignalRegex = Regex(
    "\\b(paid|sent|debited|spent|transferred|payment of|txn of|purchase|you paid)\\b",
    RegexOption.IGNORE_CASE
  )
  private val merchantPatterns = listOf(
    Regex("(?:paid|sent|transferred)\\s+(?:₹|Rs\\.?|INR)?\\s*[\\d,.]+\\s+(?:to|at)\\s+([A-Za-z0-9 &\\-_.]+?)(?:\\s+via|\\s+on|\\s+ref|\\s+from|\\.|\\n|$)", RegexOption.IGNORE_CASE),
    Regex("(?:to|at|for|via)\\s+([A-Za-z0-9 &\\-_.]+?)(?:\\s+on|\\s+ref|\\s+txn|\\s+UPI|\\.|\\n|$)", RegexOption.IGNORE_CASE)
  )

  fun parse(title: String, body: String): ParsedUpiNotification? {
    val combined = "$title\n$body".trim()
    if (combined.isEmpty()) return null
    if (ignoreCreditOrOtpRegex.containsMatchIn(combined)) return null
    if (!debitSignalRegex.containsMatchIn(combined)) return null

    val match = amountRegex.find(combined) ?: return null
    val rawAmt = match.groupValues[1].replace(",", "")
    val amount = rawAmt.toDoubleOrNull() ?: return null
    if (amount <= 0.0) return null

    var merchant = ""
    for (pattern in merchantPatterns) {
      val m = pattern.find(combined)
      if (m != null && m.groupValues.size > 1) {
        merchant = m.groupValues[1].trim().replace(Regex("\\s+"), " ")
        if (merchant.length >= 2) break
      }
    }
    if (merchant.isEmpty()) {
      merchant = title.take(40).ifBlank { "UPI Payment" }
    }

    return ParsedUpiNotification(
      amount = amount,
      merchant = merchant,
      categoryId = guessCategoryId(merchant)
    )
  }

  fun guessCategoryId(note: String): String {
    val t = note.lowercase(Locale.ROOT)
    return when {
      Regex("zomato|swiggy|food|lunch|dinner|breakfast|mcdonald|kfc|burger|pizza|restaurant|cafe|coffee|starbucks|chai").containsMatchIn(t) -> "cat-food"
      Regex("uber|ola|rapido|petrol|fuel|gas|train|flight|bus|metro|irctc|makemytrip").containsMatchIn(t) -> "cat-transport"
      Regex("amazon|flipkart|myntra|zara|clothes|shopping|shoes|mart|supermarket|grocery|groceries|bigbasket|blinkit|zepto").containsMatchIn(t) -> "cat-shopping"
      Regex("school|college|tuition|udemy|coursera|book|stationery|fee").containsMatchIn(t) -> "cat-education"
      Regex("hospital|doctor|pharmacy|medicine|apollo|1mg|clinic|health|gym").containsMatchIn(t) -> "cat-health"
      Regex("recharge|mobile|sim|jio|airtel|vi\\b|bsnl").containsMatchIn(t) -> "cat-recharge"
      Regex("emi|loan|installment").containsMatchIn(t) -> "cat-emi"
      Regex("rent|electricity|water|wifi|internet|bill|insurance").containsMatchIn(t) -> "cat-bills"
      Regex("movie|netflix|prime|hotstar|spotify|game|steam|party|club|trip|fun").containsMatchIn(t) -> "cat-fun"
      else -> "cat-other-exp"
    }
  }
}
