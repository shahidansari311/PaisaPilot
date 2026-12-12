import { SharedRoomEntry } from '../types/database';

export type SplitType = 'equal' | 'exact' | 'percent' | 'shares';

export interface SplitParticipantInfo {
  id: string;
  name: string;
}

export interface SplitExpenseInput {
  id: string;
  paidBy: string;
  totalAmount: number;
  isSettlement?: boolean;
}

export interface SplitShareInput {
  participantId: string;
  owedAmount: number;
}

export interface SettlementTransfer {
  fromId: string;
  from: string;
  toId: string;
  to: string;
  amount: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Distribute `totalAmount` across `participantIds` according to `splitType`,
 * absorbing any floating-point rounding remainder onto the first participant.
 */
export function computeSharesForExpense(
  totalAmount: number,
  participantIds: string[],
  splitType: SplitType = 'equal',
  values: Record<string, number> = {}
): { shares: Record<string, number>; error?: string } {
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    return { shares: {}, error: 'Amount must be greater than 0.' };
  }
  if (participantIds.length === 0) {
    return { shares: {}, error: 'At least one participant must be included.' };
  }

  const shares: Record<string, number> = {};

  if (splitType === 'equal') {
    const base = Math.floor((totalAmount / participantIds.length) * 100) / 100;
    let assigned = 0;
    participantIds.forEach((id, idx) => {
      if (idx === participantIds.length - 1) {
        shares[id] = round2(totalAmount - assigned);
      } else {
        shares[id] = base;
        assigned = round2(assigned + base);
      }
    });
    return { shares };
  }

  if (splitType === 'exact') {
    let sum = 0;
    for (const id of participantIds) {
      const val = Number(values[id] || 0);
      if (val < 0 || !Number.isFinite(val)) {
        return { shares: {}, error: 'Exact amounts cannot be negative.' };
      }
      shares[id] = round2(val);
      sum = round2(sum + shares[id]);
    }
    if (Math.abs(sum - round2(totalAmount)) > 0.02) {
      return {
        shares: {},
        error: `Exact amounts (${sum.toFixed(2)}) must equal total (${totalAmount.toFixed(2)}).`,
      };
    }
    return { shares };
  }

  if (splitType === 'percent') {
    let pctSum = 0;
    for (const id of participantIds) {
      const pct = Number(values[id] || 0);
      if (pct < 0 || !Number.isFinite(pct)) {
        return { shares: {}, error: 'Percentages cannot be negative.' };
      }
      pctSum = round2(pctSum + pct);
    }
    if (Math.abs(pctSum - 100) > 0.1) {
      return { shares: {}, error: `Percentages (${pctSum.toFixed(1)}%) must total 100%.` };
    }
    let assigned = 0;
    participantIds.forEach((id, idx) => {
      if (idx === participantIds.length - 1) {
        shares[id] = round2(totalAmount - assigned);
      } else {
        const amt = round2((totalAmount * Number(values[id] || 0)) / 100);
        shares[id] = amt;
        assigned = round2(assigned + amt);
      }
    });
    return { shares };
  }

  // splitType === 'shares'
  let weightSum = 0;
  for (const id of participantIds) {
    const w = Number(values[id] ?? 1);
    if (w < 0 || !Number.isFinite(w)) {
      return { shares: {}, error: 'Share weights cannot be negative.' };
    }
    weightSum += w;
  }
  if (weightSum <= 0) {
    return { shares: {}, error: 'Total shares must be greater than 0.' };
  }
  let assigned = 0;
  participantIds.forEach((id, idx) => {
    if (idx === participantIds.length - 1) {
      shares[id] = round2(totalAmount - assigned);
    } else {
      const w = Number(values[id] ?? 1);
      const amt = round2((totalAmount * w) / weightSum);
      shares[id] = amt;
      assigned = round2(assigned + amt);
    }
  });
  return { shares };
}

/**
 * Compute transfers needed to settle a group.
 * When `simplify` is true (default), performs greedy debt simplification.
 * When `simplify` is false, nets only direct pairs (who paid for whom).
 */
export function calculateGroupSettlements(
  participants: SplitParticipantInfo[],
  expenses: SplitExpenseInput[],
  sharesByExpenseId: Record<string, SplitShareInput[]>,
  simplify: boolean = true
): SettlementTransfer[] {
  if (participants.length === 0 || expenses.length === 0) return [];
  const nameById = new Map(participants.map((p) => [p.id, p.name]));

  if (!simplify) {
    const pairNet: Record<string, number> = {};
    for (const exp of expenses) {
      const shares = sharesByExpenseId[exp.id] || [];
      for (const s of shares) {
        if (s.participantId === exp.paidBy || s.owedAmount <= 0) continue;
        const [a, b] =
          s.participantId < exp.paidBy
            ? [s.participantId, exp.paidBy]
            : [exp.paidBy, s.participantId];
        const key = `${a}__${b}`;
        const sign = s.participantId === a ? 1 : -1; // positive => a owes b
        pairNet[key] = round2((pairNet[key] || 0) + sign * s.owedAmount);
      }
    }
    const transfers: SettlementTransfer[] = [];
    for (const [key, val] of Object.entries(pairNet)) {
      if (Math.abs(val) < 0.01) continue;
      const [a, b] = key.split('__');
      const fromId = val > 0 ? a : b;
      const toId = val > 0 ? b : a;
      transfers.push({
        fromId,
        from: nameById.get(fromId) || 'Unknown',
        toId,
        to: nameById.get(toId) || 'Unknown',
        amount: round2(Math.abs(val)),
      });
    }
    return transfers;
  }

  const balances: Record<string, number> = {};
  participants.forEach((p) => {
    balances[p.id] = 0;
  });

  for (const exp of expenses) {
    if (balances[exp.paidBy] !== undefined) {
      balances[exp.paidBy] += Number(exp.totalAmount);
    }
    const shares = sharesByExpenseId[exp.id] || [];
    for (const share of shares) {
      if (balances[share.participantId] !== undefined) {
        balances[share.participantId] -= Number(share.owedAmount);
      }
    }
  }

  const debtors = Object.keys(balances)
    .filter((k) => balances[k] < -0.01)
    .map((k) => ({ id: k, amount: -balances[k] }))
    .sort((a, b) => b.amount - a.amount);
  const creditors = Object.keys(balances)
    .filter((k) => balances[k] > 0.01)
    .map((k) => ({ id: k, amount: balances[k] }))
    .sort((a, b) => b.amount - a.amount);

  const results: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const settleAmount = round2(Math.min(debtors[i].amount, creditors[j].amount));
    if (settleAmount >= 0.01) {
      results.push({
        fromId: debtors[i].id,
        from: nameById.get(debtors[i].id) || 'Unknown',
        toId: creditors[j].id,
        to: nameById.get(creditors[j].id) || 'Unknown',
        amount: settleAmount,
      });
    }
    debtors[i].amount = round2(debtors[i].amount - settleAmount);
    creditors[j].amount = round2(creditors[j].amount - settleAmount);

    if (debtors[i].amount < 0.01) i++;
    if (creditors[j].amount < 0.01) j++;
  }
  return results;
}

/**
 * Compute per-member net balances for a group (positive = owed money, negative = owes money).
 */
export function calculateGroupMemberBalances(
  participants: SplitParticipantInfo[],
  expenses: SplitExpenseInput[],
  sharesByExpenseId: Record<string, SplitShareInput[]>
): Record<string, number> {
  const balances: Record<string, number> = {};
  participants.forEach((p) => {
    balances[p.id] = 0;
  });

  for (const exp of expenses) {
    if (balances[exp.paidBy] !== undefined) {
      balances[exp.paidBy] = round2(balances[exp.paidBy] + Number(exp.totalAmount));
    }
    const shares = sharesByExpenseId[exp.id] || [];
    for (const share of shares) {
      if (balances[share.participantId] !== undefined) {
        balances[share.participantId] = round2(
          balances[share.participantId] - Number(share.owedAmount)
        );
      }
    }
  }
  return balances;
}

/**
 * Given "member `fromId` paid `amount`", automatically distribute that payment across
 * the group's creditors (highest owed first), falling back to equal distribution across
 * remaining members if `amount` exceeds outstanding positive balances.
 */
export function allocateSettlementPayment(
  fromId: string,
  amount: number,
  participants: SplitParticipantInfo[],
  expenses: SplitExpenseInput[],
  sharesByExpenseId: Record<string, SplitShareInput[]>
): SettlementTransfer[] {
  if (!fromId || !Number.isFinite(amount) || amount <= 0) return [];
  const others = participants.filter((p) => p.id !== fromId);
  if (others.length === 0) return [];

  const nameById = new Map(participants.map((p) => [p.id, p.name]));
  const fromName = nameById.get(fromId) || 'Someone';
  const balances = calculateGroupMemberBalances(participants, expenses, sharesByExpenseId);

  const creditors = others
    .map((p) => ({ id: p.id, name: p.name, owed: balances[p.id] || 0 }))
    .filter((c) => c.owed > 0.01)
    .sort((a, b) => b.owed - a.owed);

  const allocations: Record<string, number> = {};
  let remaining = round2(amount);

  for (const c of creditors) {
    if (remaining <= 0.005) break;
    const pay = round2(Math.min(remaining, c.owed));
    if (pay > 0) {
      allocations[c.id] = round2((allocations[c.id] || 0) + pay);
      remaining = round2(remaining - pay);
    }
  }

  // If the payer paid more than total positive creditor balances (or everyone was settled),
  // split any excess equally among the other participants so the full payment is tracked.
  if (remaining > 0.01) {
    const base = Math.floor((remaining / others.length) * 100) / 100;
    let extraAssigned = 0;
    others.forEach((p, idx) => {
      const share = idx === others.length - 1 ? round2(remaining - extraAssigned) : base;
      extraAssigned = round2(extraAssigned + share);
      if (share > 0) {
        allocations[p.id] = round2((allocations[p.id] || 0) + share);
      }
    });
  }

  return Object.entries(allocations)
    .filter(([, amt]) => amt >= 0.01)
    .map(([toId, amt]) => ({
      fromId,
      from: fromName,
      toId,
      to: nameById.get(toId) || 'Unknown',
      amount: amt,
    }));
}

/**
 * Compute per-member net balances for a Shared Room from pending entries.
 */
export function calculateSharedRoomBalances(
  entries: Pick<SharedRoomEntry, 'paidByMemberId' | 'amount' | 'isPaid'>[],
  memberIds: string[]
): Record<string, number> {
  const bals: Record<string, number> = {};
  const pending = entries.filter((e) => !e.isPaid);
  for (const e of pending) {
    if (!bals[e.paidByMemberId]) bals[e.paidByMemberId] = 0;
    bals[e.paidByMemberId] += e.amount;
    for (const mid of memberIds) {
      if (mid !== e.paidByMemberId) {
        if (!bals[mid]) bals[mid] = 0;
        bals[mid] -= e.amount;
      }
    }
  }
  return bals;
}
