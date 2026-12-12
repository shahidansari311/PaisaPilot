import { validateBackupPayload } from '../utils/backup';
import { getCycleMonthKey } from '../utils/budgetCycle';

describe('backup validation', () => {
  it('accepts valid version 1 backup payloads', () => {
    expect(
      validateBackupPayload({
        version: 1,
        exportedAt: '2026-12-12T00:00:00Z',
        tables: { transactions: [] },
        asyncStorage: { shared_rooms: null, live_split_groups: null },
      })
    ).toBe(true);
  });

  it('rejects malformed or wrong-version backup payloads', () => {
    expect(validateBackupPayload(null)).toBe(false);
    expect(validateBackupPayload({ version: 2, tables: { transactions: [] } })).toBe(false);
    expect(validateBackupPayload({ version: 1, tables: {} })).toBe(false);
  });
});

describe('budgetCycle', () => {
  it('computes billing cycle month key respecting custom monthStartDay', () => {
    const { month } = getCycleMonthKey(new Date(2026, 6, 3), 10); // July 3 with cycle start 10 => June cycle
    expect(month).toBe('2026-06');
  });
});
