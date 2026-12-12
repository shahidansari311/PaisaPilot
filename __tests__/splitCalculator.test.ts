import {
  allocateSettlementPayment,
  calculateGroupSettlements,
  calculateSharedRoomBalances,
  computeSharesForExpense,
} from '../utils/splitCalculator';

describe('computeSharesForExpense', () => {
  it('splits equal amounts and absorbs rounding remainder cleanly', () => {
    const { shares, error } = computeSharesForExpense(100, ['a', 'b', 'c'], 'equal');
    expect(error).toBeUndefined();
    expect(shares).toEqual({ a: 33.33, b: 33.33, c: 33.34 });
    expect(Object.values(shares).reduce((s, v) => s + v, 0)).toBeCloseTo(100, 2);
  });

  it('validates exact amounts sum to total', () => {
    const bad = computeSharesForExpense(500, ['a', 'b'], 'exact', { a: 200, b: 250 });
    expect(bad.error).toBeDefined();

    const ok = computeSharesForExpense(500, ['a', 'b'], 'exact', { a: 350, b: 150 });
    expect(ok.error).toBeUndefined();
    expect(ok.shares).toEqual({ a: 350, b: 150 });
  });

  it('splits by percentage totaling 100%', () => {
    const { shares, error } = computeSharesForExpense(1000, ['a', 'b'], 'percent', { a: 60, b: 40 });
    expect(error).toBeUndefined();
    expect(shares).toEqual({ a: 600, b: 400 });
  });

  it('splits by share weights (2x / 1x)', () => {
    const { shares, error } = computeSharesForExpense(900, ['a', 'b'], 'shares', { a: 2, b: 1 });
    expect(error).toBeUndefined();
    expect(shares).toEqual({ a: 600, b: 300 });
  });
});

describe('calculateGroupSettlements', () => {
  const parts = [
    { id: 'u1', name: 'Alice' },
    { id: 'u2', name: 'Bob' },
    { id: 'u3', name: 'Charlie' },
  ];

  it('simplifies chained debts greedily when simplify=true', () => {
    // Alice pays 300 for Bob; Bob pays 300 for Charlie => Charlie owes Alice 300
    const expenses = [
      { id: 'e1', paidBy: 'u1', totalAmount: 300 },
      { id: 'e2', paidBy: 'u2', totalAmount: 300 },
    ];
    const shares = {
      e1: [{ participantId: 'u2', owedAmount: 300 }],
      e2: [{ participantId: 'u3', owedAmount: 300 }],
    };

    const simplified = calculateGroupSettlements(parts, expenses, shares, true);
    expect(simplified).toEqual([
      { fromId: 'u3', from: 'Charlie', toId: 'u1', to: 'Alice', amount: 300 },
    ]);

    const direct = calculateGroupSettlements(parts, expenses, shares, false);
    expect(direct).toHaveLength(2);
  });
});

describe('calculateSharedRoomBalances', () => {
  it('computes net balances ignoring paid entries', () => {
    const bals = calculateSharedRoomBalances(
      [
        { paidByMemberId: 'me', amount: 500, isPaid: false },
        { paidByMemberId: 'rm', amount: 200, isPaid: false },
        { paidByMemberId: 'rm', amount: 1000, isPaid: true },
      ],
      ['me', 'rm']
    );
    expect(bals.me).toBe(300);
    expect(bals.rm).toBe(-300);
  });
});

describe('allocateSettlementPayment', () => {
  const parts = [
    { id: 'u1', name: 'Alice' },
    { id: 'u2', name: 'Bob' },
    { id: 'u3', name: 'Rahul' },
  ];

  it('auto-distributes a settlement payment across creditors highest-owed first', () => {
    // Alice paid 500 for Rahul, Bob paid 300 for Rahul -> Rahul owes Alice 500 & Bob 300
    const expenses = [
      { id: 'e1', paidBy: 'u1', totalAmount: 500 },
      { id: 'e2', paidBy: 'u2', totalAmount: 300 },
    ];
    const shares = {
      e1: [{ participantId: 'u3', owedAmount: 500 }],
      e2: [{ participantId: 'u3', owedAmount: 300 }],
    };

    const transfers = allocateSettlementPayment('u3', 650, parts, expenses, shares);
    expect(transfers).toEqual([
      { fromId: 'u3', from: 'Rahul', toId: 'u1', to: 'Alice', amount: 500 },
      { fromId: 'u3', from: 'Rahul', toId: 'u2', to: 'Bob', amount: 150 },
    ]);
  });
});
