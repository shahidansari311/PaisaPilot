import { guessCategoryId } from './autoCategorize';

export interface ParsedSmsTransaction {
  amount: number;
  type: 'income' | 'expense';
  note: string;
  categoryId: string;
  rawText: string;
}

export function parseSMSText(text: string): ParsedSmsTransaction | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const amountMatch = trimmed.match(/(?:INR|Rs\.?|₹)\s*([\d,]+\.?\d*)/i);
  if (!amountMatch) return null;
  const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
  if (!amount || amount <= 0 || !Number.isFinite(amount)) return null;

  let type: 'income' | 'expense' = 'expense';
  if (/credited|received|refund|deposited|cashback|added/i.test(trimmed)) {
    type = 'income';
  } else if (/debited|spent|paid|deducted|withdrawn|purchase/i.test(trimmed)) {
    type = 'expense';
  }

  let note = '';
  const merchantPatterns = [
    /(?:at|to|for|via)\s+([A-Za-z0-9 &\-_.]+?)(?:\s+on|\s+ref|\s+txn|\s+UPI|\s*\.|\s*$)/i,
    /(?:merchant|payee)[:.\s]+([A-Za-z0-9 &\-_]+)/i,
  ];
  for (const p of merchantPatterns) {
    const m = trimmed.match(p);
    if (m?.[1]) {
      note = m[1].trim().replace(/\s+/g, ' ');
      break;
    }
  }
  if (!note) note = type === 'income' ? 'SMS Income' : 'SMS Expense';

  return {
    amount,
    type,
    note,
    categoryId: guessCategoryId(note, type),
    rawText: trimmed,
  };
}

/**
 * Parse one or multiple SMS messages pasted together (separated by blank lines or newlines).
 */
export function parseSMSBatch(text: string): ParsedSmsTransaction[] {
  const blocks = text
    .split(/\n{2,}|\r\n{2,}/)
    .flatMap((block) => {
      const lines = block
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      // If a single block has multiple lines each containing an amount, treat each line as its own SMS
      const amountLines = lines.filter((l) => /(?:INR|Rs\.?|₹)\s*[\d,]+/i.test(l));
      return amountLines.length > 1 ? lines : [block.trim()];
    })
    .filter(Boolean);

  const results: ParsedSmsTransaction[] = [];
  for (const b of blocks) {
    const parsed = parseSMSText(b);
    if (parsed) results.push(parsed);
  }
  return results;
}
