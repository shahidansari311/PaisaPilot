import { SQLiteDatabase } from 'expo-sqlite';
import { getMonthRange } from './dateUtils';

export interface MonthlyBudgetRow {
  id: string;
  amount: number;
  month: string;
  categoryId?: string | null;
}

export function getCycleMonthKey(referenceDate: Date, monthStartDay: number): {
  month: string;
  start: string;
  end: string;
} {
  const { start, end } = getMonthRange(referenceDate, monthStartDay);
  const startDate = new Date(start);
  const month = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}`;
  return { month, start, end };
}

/**
 * Fetch the overall monthly budget for the active billing cycle,
 * automatically carrying forward the most recent previous monthly budget if none exists yet.
 */
export async function getOrCarryOverMonthlyBudget(
  db: SQLiteDatabase,
  referenceDate: Date,
  monthStartDay: number,
  autoPersist: boolean = true
): Promise<MonthlyBudgetRow | null> {
  const { month } = getCycleMonthKey(referenceDate, monthStartDay);

  let budget = await db.getFirstAsync<MonthlyBudgetRow>(
    `SELECT id, amount, month, categoryId FROM budgets WHERE period = 'monthly' AND (categoryId IS NULL OR categoryId = '') AND month = ? LIMIT 1`,
    [month]
  );

  if (!budget) {
    const legacy = await db.getFirstAsync<MonthlyBudgetRow>(
      `SELECT id, amount, month, categoryId FROM budgets WHERE period = 'monthly' AND (categoryId IS NULL OR categoryId = '') AND (month IS NULL OR month = '') LIMIT 1`
    );
    if (legacy) return legacy;

    const last = await db.getFirstAsync<MonthlyBudgetRow>(
      `SELECT id, amount, month, categoryId FROM budgets WHERE period = 'monthly' AND (categoryId IS NULL OR categoryId = '') AND month IS NOT NULL AND month != '' ORDER BY month DESC LIMIT 1`
    );
    if (last && last.month < month) {
      const newId = 'budget-' + Date.now();
      if (autoPersist) {
        await db.runAsync(
          `INSERT INTO budgets (id, amount, period, month, createdAt) VALUES (?, ?, 'monthly', ?, ?)`,
          [newId, last.amount, month, new Date().toISOString()]
        );
      }
      budget = { id: newId, amount: last.amount, month };
    }
  }

  return budget || null;
}
