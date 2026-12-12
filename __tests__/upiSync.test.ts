import { drainPendingUpiTransactions } from '../utils/upiSync';
import {
  consumePendingUpiTransactions,
  isUpiAutoDetectAvailable,
  setUpiAutoDetectConfig,
} from '../services/upiAutoDetect';

function createMockDb() {
  const runAsync = jest.fn().mockResolvedValue({ changes: 1 });
  const withTransactionAsync = jest.fn(async (fn: () => Promise<void>) => {
    await fn();
  });
  return {
    runAsync,
    withTransactionAsync,
  } as any;
}

describe('UPI Auto-Detect bridge and SQLite sync', () => {
  it('safely reports unavailable native module in Jest / Expo Go environment', () => {
    expect(isUpiAutoDetectAvailable()).toBe(false);
    expect(consumePendingUpiTransactions()).toEqual([]);
    expect(() => setUpiAutoDetectConfig(true, 'popup')).not.toThrow();
  });

  it('inserts valid staged UPI transactions into SQLite', async () => {
    const db = createMockDb();
    const timestampMs = new Date(2026, 4, 10, 14, 30, 5).getTime();

    const count = await drainPendingUpiTransactions(db, () => [
      {
        id: 'upi-1',
        amount: 250,
        note: 'Zomato Lunch',
        categoryId: 'cat-food',
        timestampMs,
      },
      {
        id: 'upi-2',
        amount: 90,
        note: '',
        categoryId: '',
        timestampMs,
      },
    ]);

    expect(count).toBe(2);
    expect(db.withTransactionAsync).toHaveBeenCalledTimes(1);
    expect(db.runAsync).toHaveBeenCalledTimes(2);
    expect(db.runAsync).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('INSERT OR IGNORE INTO transactions'),
      ['upi-1', 'default-wallet', 'cat-food', 250, '2026-05-10T14:30:05', 'Zomato Lunch', '2026-05-10T14:30:05']
    );
    expect(db.runAsync).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT OR IGNORE INTO transactions'),
      ['upi-2', 'default-wallet', 'cat-other', 90, '2026-05-10T14:30:05', 'UPI Payment', '2026-05-10T14:30:05']
    );
  });

  it('ignores empty queue, invalid JSON, and invalid entries', async () => {
    const db = createMockDb();

    expect(await drainPendingUpiTransactions(db, () => [])).toBe(0);
    expect(await drainPendingUpiTransactions(db, () => '{bad json')).toBe(0);
    expect(
      await drainPendingUpiTransactions(db, () => [
        { id: '', amount: 100, note: 'Missing id', categoryId: 'cat-other', timestampMs: Date.now() },
        { id: 'upi-neg', amount: -50, note: 'Negative', categoryId: 'cat-other', timestampMs: Date.now() },
      ])
    ).toBe(0);

    expect(db.withTransactionAsync).not.toHaveBeenCalled();
    expect(db.runAsync).not.toHaveBeenCalled();
  });
});
