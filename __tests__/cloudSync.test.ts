import { formatPhoneDisplay, isValidPhone, normalizePhone } from '../utils/phone';
import { mergeSyncedLiveGroups, LocalLiveGroup } from '../store/useLiveSplitStore';
import { mergeSyncedSharedRooms, LocalSharedRoom } from '../store/useSharedRoomStore';
import { calculateGroupSettlements, calculateSharedRoomBalances } from '../utils/splitCalculator';

describe('phone utilities', () => {
  it('normalizes Indian phone formats consistently', () => {
    expect(normalizePhone('+91 98765-43210')).toBe('9876543210');
    expect(normalizePhone('919876543210')).toBe('9876543210');
    expect(normalizePhone('09876543210')).toBe('9876543210');
    expect(normalizePhone('9876543210')).toBe('9876543210');
    expect(normalizePhone('  98765 43210  ')).toBe('9876543210');
    expect(normalizePhone('')).toBe('');
  });

  it('validates 10-digit numbers only', () => {
    expect(isValidPhone('+91 9876543210')).toBe(true);
    expect(isValidPhone('987654321')).toBe(false);
    expect(isValidPhone('abc')).toBe(false);
    expect(isValidPhone('')).toBe(false);
  });

  it('formats normalized numbers for display', () => {
    expect(formatPhoneDisplay('9876543210')).toBe('+91 98765 43210');
    expect(formatPhoneDisplay(null)).toBe('');
  });
});

describe('mergeSyncedLiveGroups', () => {
  it('adds auto-discovered cloud groups, removes left cloud-linked groups, and preserves legacy unlinked groups', () => {
    const current: LocalLiveGroup[] = [
      {
        groupId: 'LEFT1',
        myMemberId: 'm1',
        myName: 'Shahid',
        groupName: 'Left Trip',
        joinedAt: '2026-01-01T00:00:00.000Z',
        cloudLinked: true,
      },
      {
        groupId: 'OLD1',
        myMemberId: 'm2',
        myName: 'Shahid',
        groupName: 'Legacy Code Group',
        joinedAt: '2026-01-02T00:00:00.000Z',
      },
    ];
    const activeCloud: LocalLiveGroup[] = [
      {
        groupId: 'NEW1',
        myMemberId: 'm3',
        myName: 'Shahid',
        groupName: 'Goa Auto Group',
        joinedAt: '2026-02-01T00:00:00.000Z',
      },
    ];

    const merged = mergeSyncedLiveGroups(current, activeCloud);
    expect(merged.map((g) => g.groupId)).toEqual(['NEW1', 'OLD1']);
    expect(merged.find((g) => g.groupId === 'NEW1')?.cloudLinked).toBe(true);
  });
});

describe('mergeSyncedSharedRooms', () => {
  it('adds auto-discovered cloud rooms and removes left cloud-linked rooms', () => {
    const current: LocalSharedRoom[] = [
      {
        roomCode: 'RMLEFT',
        myMemberId: 'r1',
        myName: 'Shahid',
        roomName: 'Old Flat',
        joinedAt: '2026-01-01T00:00:00.000Z',
        cloudLinked: true,
      },
    ];
    const activeCloud: LocalSharedRoom[] = [
      {
        roomCode: 'RMNEW',
        myMemberId: 'r2',
        myName: 'Shahid',
        roomName: 'PG 302',
        joinedAt: '2026-02-01T00:00:00.000Z',
      },
    ];

    const merged = mergeSyncedSharedRooms(current, activeCloud);
    expect(merged.map((r) => r.roomCode)).toEqual(['RMNEW']);
    expect(merged[0].cloudLinked).toBe(true);
  });
});

describe('soft-leave balance handling', () => {
  it('keeps historical live group names accurate when a member leaves', () => {
    const settlements = calculateGroupSettlements(
      [
        { id: 'a', name: 'Alice' },
        { id: 'b', name: 'Bob (Left)' },
      ],
      [{ id: 'e1', paidBy: 'a', totalAmount: 200 }],
      { e1: [{ participantId: 'a', owedAmount: 100 }, { participantId: 'b', owedAmount: 100 }] }
    );
    expect(settlements).toEqual([
      { fromId: 'b', from: 'Bob (Left)', toId: 'a', to: 'Alice', amount: 100 },
    ]);
  });

  it('excludes left members from new shared room balance deductions', () => {
    const bals = calculateSharedRoomBalances(
      [{ paidByMemberId: 'a', amount: 300, isPaid: false }],
      ['a', 'c'] // 'b' left so excluded from activeMemberIds
    );
    expect(bals['a']).toBe(300);
    expect(bals['c']).toBe(-300);
    expect(bals['b']).toBeUndefined();
  });
});
