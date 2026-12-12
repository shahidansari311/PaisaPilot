package expo.modules.upiautodetect

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

class UpiPopupActivity : Activity() {
  companion object {
    const val EXTRA_AMOUNT = "extra_amount"
    const val EXTRA_MERCHANT = "extra_merchant"
    const val EXTRA_CATEGORY_ID = "extra_category_id"
  }

  private var selectedCategoryId = "cat-other-exp"
  private val categoryOptions = listOf(
    "cat-food" to "Food",
    "cat-transport" to "Transport",
    "cat-shopping" to "Shopping",
    "cat-bills" to "Bills",
    "cat-recharge" to "Recharge",
    "cat-fun" to "Fun",
    "cat-other-exp" to "Other"
  )

  private fun dp(v: Int): Int {
    return TypedValue.applyDimension(
      TypedValue.COMPLEX_UNIT_DIP,
      v.toFloat(),
      resources.displayMetrics
    ).toInt()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    val initAmount = intent.getDoubleExtra(EXTRA_AMOUNT, 0.0)
    val initMerchant = intent.getStringExtra(EXTRA_MERCHANT) ?: "UPI Payment"
    selectedCategoryId = intent.getStringExtra(EXTRA_CATEGORY_ID) ?: "cat-other-exp"

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.BOTTOM
      setBackgroundColor(Color.parseColor("#88000000"))
      setPadding(dp(12), dp(24), dp(12), dp(16))
      setOnClickListener { closePopup() }
    }

    val cardBg = GradientDrawable().apply {
      setColor(Color.parseColor("#18181B"))
      cornerRadius = dp(24).toFloat()
      setStroke(dp(1), Color.parseColor("#2E2E3A"))
    }

    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      background = cardBg
      setPadding(dp(20), dp(20), dp(20), dp(20))
      isClickable = true
    }

    val badge = TextView(this).apply {
      text = "UPI PAYMENT DETECTED"
      textSize = 11f
      setTypeface(null, Typeface.BOLD)
      setTextColor(Color.parseColor("#A78BFA"))
    }
    card.addView(badge)

    val title = TextView(this).apply {
      text = "Add to PaisaPilot?"
      textSize = 20f
      setTypeface(null, Typeface.BOLD)
      setTextColor(Color.WHITE)
      setPadding(0, dp(4), 0, dp(14))
    }
    card.addView(title)

    val inputBg = {
      GradientDrawable().apply {
        setColor(Color.parseColor("#23232D"))
        cornerRadius = dp(14).toFloat()
        setStroke(dp(1), Color.parseColor("#323240"))
      }
    }

    val amtLabel = TextView(this).apply {
      text = "Amount (₹)"
      textSize = 12f
      setTextColor(Color.parseColor("#A1A1AA"))
      setPadding(0, 0, 0, dp(4))
    }
    card.addView(amtLabel)

    val amountInput = EditText(this).apply {
      setText(if (initAmount > 0) initAmount.toString().removeSuffix(".0") else "")
      hint = "0"
      setHintTextColor(Color.parseColor("#71717A"))
      setTextColor(Color.parseColor("#34D399"))
      textSize = 22f
      setTypeface(null, Typeface.BOLD)
      inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
      background = inputBg()
      setPadding(dp(14), dp(12), dp(14), dp(12))
    }
    card.addView(amountInput)

    val noteLabel = TextView(this).apply {
      text = "What was it for?"
      textSize = 12f
      setTextColor(Color.parseColor("#A1A1AA"))
      setPadding(0, dp(12), 0, dp(4))
    }
    card.addView(noteLabel)

    val noteInput = EditText(this).apply {
      setText(initMerchant)
      hint = "e.g. Zomato, Groceries, Auto"
      setHintTextColor(Color.parseColor("#71717A"))
      setTextColor(Color.WHITE)
      textSize = 15f
      background = inputBg()
      setPadding(dp(14), dp(12), dp(14), dp(12))
    }
    card.addView(noteInput)

    val catLabel = TextView(this).apply {
      text = "Category"
      textSize = 12f
      setTextColor(Color.parseColor("#A1A1AA"))
      setPadding(0, dp(12), 0, dp(6))
    }
    card.addView(catLabel)

    val chipRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
    val chipViews = mutableListOf<Pair<String, TextView>>()

    fun refreshChips() {
      chipViews.forEach { (catId, tv) ->
        val selected = catId == selectedCategoryId
        tv.background = GradientDrawable().apply {
          setColor(Color.parseColor(if (selected) "#9333EA" else "#23232D"))
          cornerRadius = dp(16).toFloat()
          setStroke(dp(1), Color.parseColor(if (selected) "#A78BFA" else "#323240"))
        }
        tv.setTextColor(Color.parseColor(if (selected) "#FFFFFF" else "#D4D4D8"))
      }
    }

    categoryOptions.forEach { (catId, label) ->
      val chip = TextView(this).apply {
        text = label
        textSize = 13f
        setTypeface(null, Typeface.BOLD)
        setPadding(dp(14), dp(8), dp(14), dp(8))
        val lp = LinearLayout.LayoutParams(
          ViewGroup.LayoutParams.WRAP_CONTENT,
          ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { rightMargin = dp(8) }
        layoutParams = lp
        setOnClickListener {
          selectedCategoryId = catId
          refreshChips()
        }
      }
      chipViews.add(catId to chip)
      chipRow.addView(chip)
    }
    refreshChips()

    val chipScroll = HorizontalScrollView(this).apply {
      isHorizontalScrollBarEnabled = false
      addView(chipRow)
    }
    card.addView(chipScroll)

    val btnRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      setPadding(0, dp(18), 0, 0)
    }

    val ignoreBtn = Button(this).apply {
      text = "Ignore"
      isAllCaps = false
      setTextColor(Color.parseColor("#D4D4D8"))
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#27272A"))
        cornerRadius = dp(14).toFloat()
      }
      layoutParams = LinearLayout.LayoutParams(0, dp(48), 1f).apply { rightMargin = dp(10) }
      setOnClickListener { closePopup() }
    }

    val saveBtn = Button(this).apply {
      text = "Save Expense"
      isAllCaps = false
      setTextColor(Color.WHITE)
      setTypeface(null, Typeface.BOLD)
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#9333EA"))
        cornerRadius = dp(14).toFloat()
      }
      layoutParams = LinearLayout.LayoutParams(0, dp(48), 1.4f)
      setOnClickListener {
        val amt = amountInput.text.toString().toDoubleOrNull() ?: 0.0
        if (amt <= 0.0) {
          Toast.makeText(this@UpiPopupActivity, "Enter a valid amount", Toast.LENGTH_SHORT).show()
          return@setOnClickListener
        }
        val note = noteInput.text.toString().trim().ifEmpty { "UPI Payment" }
        UpiStagingStore.enqueueConfirmedTransaction(this@UpiPopupActivity, amt, note, selectedCategoryId)
        Toast.makeText(this@UpiPopupActivity, "Saved ₹${amt.toInt()} to PaisaPilot", Toast.LENGTH_SHORT).show()
        closePopup()
      }
    }

    btnRow.addView(ignoreBtn)
    btnRow.addView(saveBtn)
    card.addView(btnRow)

    root.addView(
      card,
      LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT
      )
    )
    setContentView(root)
  }

  private fun closePopup() {
    finish()
    @Suppress("DEPRECATION")
    overridePendingTransition(0, 0)
  }
}
