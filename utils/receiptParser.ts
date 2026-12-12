export interface ParsedReceipt {
  merchant: string;
  amount: number | null;
}

const IGNORED_HEADER_RE =
  /invoice|receipt|tax|gst|bill|date|tel|phone|cash\s*memo|welcome|payment\s*successful|transaction|upi\s*id|order\s*id|debited|paid\s*from/i;

const NON_FINAL_TOTAL_RE =
  /sub[\s-]*total|total\s*(?:qty|quantity|items?|savings?|discount|tax|gst|cgst|sgst)/i;

const FINAL_TOTAL_RE =
  /(?:grand\s*total|net\s*(?:amount|payable)|amount\s*(?:payable|paid)|bill\s*amount|final\s*(?:amount|total)|total\s*(?:amount|payable|due)|\btotal\b)/i;

function cleanMerchant(raw: string): string {
  return raw
    .replace(/[^A-Za-z0-9 &\-'.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAmountFromLine(line: string): number | null {
  const m = line.match(/(?:₹|Rs\.?|INR)?\s*([\d,]+\.\d{1,2}|[\d,]{1,7})/i);
  if (!m) return null;
  const val = parseFloat(m[1].replace(/,/g, ''));
  if (val > 0 && val < 1000000 && Number.isFinite(val)) {
    return val;
  }
  return null;
}

/**
 * Extract merchant name and total amount from raw receipt OCR text.
 */
export function parseReceiptOcrText(rawText: string): ParsedReceipt {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Check UPI payment screenshot phrasing first ("Paid to Swiggy", "To: Zomato")
  let merchant = '';
  for (const line of lines.slice(0, 10)) {
    const upiMatch = line.match(/^(?:paid\s+to|payment\s+to|paying|to\s*:)\s+(.+)$/i);
    if (upiMatch) {
      const candidate = cleanMerchant(upiMatch[1]);
      if (candidate.length >= 2 && /[A-Za-z]{2,}/.test(candidate)) {
        merchant = candidate;
        break;
      }
    }
  }

  // 2. Otherwise merchant is typically among the first non-numeric header lines
  if (!merchant) {
    for (const line of lines.slice(0, 6)) {
      if (/[A-Za-z]{3,}/.test(line) && !IGNORED_HEADER_RE.test(line)) {
        const candidate = cleanMerchant(line);
        if (candidate.length >= 3) {
          merchant = candidate;
          break;
        }
      }
    }
  }

  // 3. Prefer explicit Grand Total / Net Payable / Total lines (also check next line if label is alone)
  let totalAmount: number | null = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (NON_FINAL_TOTAL_RE.test(line)) continue;
    if (FINAL_TOTAL_RE.test(line)) {
      const val =
        extractAmountFromLine(line) ??
        (i + 1 < lines.length ? extractAmountFromLine(lines[i + 1]) : null);
      if (val !== null) {
        totalAmount = val;
        break;
      }
    }
  }

  // 4. Fallback: largest explicitly currency-prefixed number (handles "₹450" in UPI screenshots)
  if (totalAmount === null) {
    const currencyMatches = rawText.matchAll(/(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)/gi);
    let maxVal = 0;
    for (const m of currencyMatches) {
      const val = parseFloat(m[1].replace(/,/g, ''));
      if (val > maxVal && val < 1000000 && Number.isFinite(val)) maxVal = val;
    }
    if (maxVal > 0) totalAmount = maxVal;
  }

  // 5. Final fallback: largest decimal currency-like number in the receipt
  if (totalAmount === null) {
    const matches = rawText.matchAll(/([\d,]+\.\d{2})/g);
    let maxVal = 0;
    for (const m of matches) {
      const val = parseFloat(m[1].replace(/,/g, ''));
      if (val > maxVal && val < 1000000 && Number.isFinite(val)) maxVal = val;
    }
    if (maxVal > 0) totalAmount = maxVal;
  }

  return { merchant, amount: totalAmount };
}
