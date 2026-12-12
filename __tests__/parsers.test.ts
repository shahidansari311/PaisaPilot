import { parseSMSBatch, parseSMSText } from '../utils/smsParser';
import { parseCSVDate, parseCSVRows } from '../utils/csvParser';
import { parseReceiptOcrText } from '../utils/receiptParser';

describe('smsParser', () => {
  it('extracts amount, expense type, merchant, and category from bank SMS', () => {
    const res = parseSMSText(
      'Your A/c XX1234 is debited by INR 450.50 on 19-07-2026 at ZOMATO UPI Ref:123456'
    );
    expect(res).toMatchObject({
      amount: 450.5,
      type: 'expense',
      note: 'ZOMATO',
      categoryId: 'cat-food',
    });
  });

  it('detects credited income SMS and supports batch parsing', () => {
    const batch = parseSMSBatch(
      'Rs. 5000 credited to your A/c via Freelance payout.\n\nINR 299 spent at JIO RECHARGE on 12-12-2026.'
    );
    expect(batch).toHaveLength(2);
    expect(batch[0].type).toBe('income');
    expect(batch[0].amount).toBe(5000);
    expect(batch[1].type).toBe('expense');
    expect(batch[1].categoryId).toBe('cat-recharge');
  });
});

describe('csvParser', () => {
  it('parses Indian DD/MM/YYYY and DD-MM-YYYY dates into local YYYY-MM-DDTHH:MM:SS', () => {
    const ref = new Date(2026, 5, 1, 14, 30, 0);
    expect(parseCSVDate('19/07/2026', ref)).toBe('2026-07-19T14:30:00');
    expect(parseCSVDate('05-01-2026', ref)).toBe('2026-01-05T14:30:00');
  });

  it('auto-categorizes imported CSV rows', () => {
    const { valid, failed } = parseCSVRows([
      { Date: '15/08/2026', Description: 'SWIGGY ORDER', Withdrawal: '320.00' },
      { Date: '16/08/2026', Description: 'Monthly Salary', Deposit: '25000' },
      { Date: '17/08/2026', Description: 'Bad Row', Type: 'expense', Amount: '0' },
    ]);
    expect(valid).toHaveLength(2);
    expect(failed).toBe(1);
    expect(valid[0]).toMatchObject({ type: 'expense', amount: 320, categoryId: 'cat-food' });
    expect(valid[1]).toMatchObject({ type: 'income', amount: 25000, categoryId: 'cat-salary' });
  });
});

describe('receiptParser', () => {
  it('extracts store name and grand total from OCR receipt text', () => {
    const parsed = parseReceiptOcrText(
      'RELIANCE SMART\nBill No: 102\nMilk 60.00\nBread 45.00\nGrand Total: ₹105.00'
    );
    expect(parsed.merchant).toBe('RELIANCE SMART');
    expect(parsed.amount).toBe(105);
  });

  it('extracts merchant and amount from uploaded UPI payment screenshots', () => {
    const parsed = parseReceiptOcrText(
      'Payment Successful\nPaid to Zomato\n₹450\nUPI ID: zomato@icici'
    );
    expect(parsed.merchant).toBe('Zomato');
    expect(parsed.amount).toBe(450);
  });

  it('handles multi-line Grand Total and skips Sub Total', () => {
    const parsed = parseReceiptOcrText(
      'DMART SUPERMARKET\nSub Total 500.00\nGrand Total\n₹ 540.50'
    );
    expect(parsed.merchant).toBe('DMART SUPERMARKET');
    expect(parsed.amount).toBe(540.5);
  });
});
