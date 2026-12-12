export interface UpiPaymentParams {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}

export function extractTenDigitMobile(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return null;
}

export function normalizeWhatsAppPhone(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const tenDigit = extractTenDigitMobile(rawPhone);
  if (tenDigit) return '91' + tenDigit;
  const digits = rawPhone.replace(/\D/g, '');
  return digits.length >= 10 ? digits : null;
}

export function buildUpiPaymentUri({ upiId, payeeName, amount, note }: UpiPaymentParams): string {
  const cleanId = upiId.trim();
  const cleanAmount = Math.max(0, amount).toFixed(2);
  const params = new URLSearchParams({
    pa: cleanId,
    pn: payeeName.trim() || 'Friend',
    am: cleanAmount,
    cu: 'INR',
  });
  if (note?.trim()) {
    params.set('tn', note.trim().slice(0, 80));
  }
  return `upi://pay?${params.toString()}`;
}

export function buildPhoneUpiUri({
  phone,
  payeeName,
  amount,
  note,
}: {
  phone?: string | null;
  payeeName: string;
  amount: number;
  note?: string;
}): string | null {
  const mobile = extractTenDigitMobile(phone);
  if (!mobile) return null;
  return buildUpiPaymentUri({
    upiId: `${mobile}@upi`,
    payeeName,
    amount,
    note,
  });
}
