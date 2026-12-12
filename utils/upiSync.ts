import type { SQLiteDatabase } from 'expo-sqlite';
import {
  consumePendingUpiTransactions,
  type StagedUpiTransaction,
} from '../services/upiAutoDetect';
import { formatLocalTimestamp } from './dateUtils';

const DEFAULT_ACCOUNT_ID = 'default-wallet';
const DEFAULT_CATEGORY_ID = 'cat-other';

/**
 * Drains staged UPI transactions from native SharedPreferences into SQLite.
 * Accepts an optional consumeFn for isolated unit testing.
 */
export async function drainPendingUpiTransactions(
  db: SQLiteDatabase,
  consumeFn: () => StagedUpiTransaction[] | string = consumePendingUpiTransactions
): Promise<number> {
  let staged: StagedUpiTransaction[];
  try {
    const raw = consumeFn();
    if (typeof raw === 'string') {
      const parsed = JSON.parse(raw);
      staged = Array.isArray(parsed) ? parsed : [];
    } else {
      staged = Array.isArray(raw) ? raw : [];
    }
  } catch {
    return 0;
  }

  const valid = staged.filter(
    (item): item is StagedUpiTransaction =>
      Boolean(item) &&
      typeof item.id === 'string' &&
      item.id.length > 0 &&
      typeof item.amount === 'number' &&
      Number.isFinite(item.amount) &&
      item.amount > 0
  );

  if (valid.length === 0) {
    return 0;
  }

  let insertedCount = 0;

  await db.withTransactionAsync(async () => {
    for (const item of valid) {
      const ts =
        typeof item.timestampMs === 'number' && Number.isFinite(item.timestampMs)
          ? new Date(item.timestampMs)
          : new Date();
      const dateStr = formatLocalTimestamp(ts);
      const note = typeof item.note === 'string' && item.note.trim().length > 0
        ? item.note.trim()
        : 'UPI Payment';
      const categoryId =
        typeof item.categoryId === 'string' && item.categoryId.trim().length > 0
          ? item.categoryId.trim()
          : DEFAULT_CATEGORY_ID;

      const result = await db.runAsync(
        `INSERT OR IGNORE INTO transactions (id, accountId, categoryId, amount, type, date, note, createdAt)
         VALUES (?, ?, ?, ?, 'expense', ?, ?, ?)`,
        [item.id, DEFAULT_ACCOUNT_ID, categoryId, item.amount, dateStr, note, dateStr]
      );
      insertedCount += result?.changes ?? 1;
    }
  });

  return insertedCount;
}
