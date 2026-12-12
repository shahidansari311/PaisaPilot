import { guessCategoryId } from './autoCategorize';
import { formatLocalTimestamp, toLocalDateTimeString } from './dateUtils';

export interface ParsedCsvTransaction {
  amount: number;
  type: 'income' | 'expense';
  date: string;
  note: string;
  categoryId: string;
}

/**
 * Parse ISO (YYYY-MM-DD), Indian (DD/MM/YYYY, DD-MM-YYYY), or JS-parseable date strings
 * into a consistent local YYYY-MM-DDTHH:MM:SS timestamp.
 */
export function parseCSVDate(rawDate: unknown, fallback: Date = new Date()): string {
  if (typeof rawDate !== 'string' || !rawDate.trim()) {
    return formatLocalTimestamp(fallback);
  }
  const s = rawDate.trim();

  // Exact YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return toLocalDateTimeString(s, fallback);
  }

  // DD/MM/YYYY or DD-MM-YYYY (common in Indian bank CSV statements)
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    const candidate = new Date(year, month - 1, day);
    if (
      candidate.getFullYear() === year &&
      candidate.getMonth() === month - 1 &&
      candidate.getDate() === day
    ) {
      const ymd = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return toLocalDateTimeString(ymd, fallback);
    }
  }

  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return formatLocalTimestamp(parsed);
  }

  return formatLocalTimestamp(fallback);
}

export function parseCSVRows(
  rows: Record<string, any>[],
  fallbackDate: Date = new Date()
): { valid: ParsedCsvTransaction[]; failed: number } {
  const valid: ParsedCsvTransaction[] = [];
  let failed = 0;

  for (const row of rows) {
    try {
      const rawDate = row.Date || row.date || row.DATE;
      const dateStr = parseCSVDate(rawDate, fallbackDate);
      const note =
        String(
          row.Description || row.description || row.Narration || row.Note || 'Imported Transaction'
        ).trim() || 'Imported Transaction';

      let amount = 0;
      let type: 'income' | 'expense' = 'expense';

      if (row.Type || row.type || row.TYPE) {
        const t = String(row.Type || row.type || row.TYPE).toLowerCase();
        type = t === 'income' || t === 'credit' || t === 'cr' ? 'income' : 'expense';
        const rawAmt = row['Amount (INR)'] || row.Amount || row.amount || row.AMOUNT;
        amount = Math.abs(parseFloat(String(rawAmt).replace(/[^0-9.-]+/g, '')) || 0);
      } else if (row.Withdrawal || row.Debit) {
        type = 'expense';
        amount = Math.abs(parseFloat(String(row.Withdrawal || row.Debit).replace(/[^0-9.-]+/g, '')) || 0);
      } else if (row.Deposit || row.Credit) {
        type = 'income';
        amount = Math.abs(parseFloat(String(row.Deposit || row.Credit).replace(/[^0-9.-]+/g, '')) || 0);
      }

      if (amount > 0 && Number.isFinite(amount)) {
        valid.push({
          amount,
          type,
          date: dateStr,
          note,
          categoryId: guessCategoryId(note, type),
        });
      } else if (Object.keys(row).some((k) => row[k])) {
        failed++;
      }
    } catch {
      failed++;
    }
  }

  return { valid, failed };
}
