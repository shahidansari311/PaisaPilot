import { isValidYmdDate, toLocalDateTimeString, getMonthRange } from '../utils/dateUtils';
import { buildPhoneUpiUri, buildUpiPaymentUri, extractTenDigitMobile, normalizeWhatsAppPhone } from '../utils/upi';
import { formatMoney } from '../utils/currency';

describe('dateUtils', () => {
  it('validates YYYY-MM-DD calendar dates strictly', () => {
    expect(isValidYmdDate('2026-02-28')).toBe(true);
    expect(isValidYmdDate('2026-02-30')).toBe(false);
    expect(isValidYmdDate('19/07/2026')).toBe(false);
  });

  it('formats local timestamp without UTC Z suffix', () => {
    const ref = new Date(2026, 6, 15, 9, 5, 3);
    expect(toLocalDateTimeString('2026-07-15', ref)).toBe('2026-07-15T09:05:03');
  });

  it('computes custom salary-day month ranges properly', () => {
    const { start, end } = getMonthRange(new Date(2026, 6, 3), 5);
    expect(start.startsWith('2026-06-05')).toBe(true);
    expect(end.startsWith('2026-07-05')).toBe(true);
  });
});

describe('upi & currency helpers', () => {
  it('normalizes 10-digit, 0-prefixed, and 91-prefixed Indian phones', () => {
    expect(normalizeWhatsAppPhone('9876543210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('09876543210')).toBe('919876543210');
    expect(normalizeWhatsAppPhone('+91 98765 43210')).toBe('919876543210');
  });

  it('builds valid UPI payment URI', () => {
    const uri = buildUpiPaymentUri({
      upiId: 'rahul@okicici',
      payeeName: 'Rahul',
      amount: 450,
      note: 'Dinner split',
    });
    expect(uri).toContain('upi://pay?');
    expect(uri).toContain('pa=rahul%40okicici');
    expect(uri).toContain('am=450.00');
    expect(uri).toContain('cu=INR');
  });

  it('builds UPI URI from saved 10-digit mobile number and returns null when missing', () => {
    expect(extractTenDigitMobile('+91 98765 43210')).toBe('9876543210');
    expect(extractTenDigitMobile('')).toBeNull();
    expect(buildPhoneUpiUri({ phone: null, payeeName: 'Arjun', amount: 250 })).toBeNull();
    const phoneUri = buildPhoneUpiUri({ phone: '9876543210', payeeName: 'Arjun', amount: 250 });
    expect(phoneUri).toContain('pa=9876543210%40upi');
    expect(phoneUri).toContain('am=250.00');
  });

  it('formats supported currencies', () => {
    expect(formatMoney(1250, 'INR')).toContain('₹');
    expect(formatMoney(1250, 'USD')).toContain('$');
  });
});
