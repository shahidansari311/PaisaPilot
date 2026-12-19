/**
 * Normalizes mobile numbers to a canonical 10-digit Indian mobile string
 * when possible (stripping spaces, dashes, +, leading 0, or leading 91).
 */
export function normalizePhone(input: string): string {
  const digits = (input || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits.slice(0, 10);
}

/**
 * Returns true if the normalized phone number is a valid 10-digit mobile number.
 */
export function isValidPhone(input: string): boolean {
  const normalized = normalizePhone(input);
  return /^\d{10}$/.test(normalized);
}

/**
 * Formats a normalized 10-digit number for friendly display.
 */
export function formatPhoneDisplay(phone?: string | null): string {
  if (!phone) return '';
  const norm = normalizePhone(phone);
  if (norm.length === 10) {
    return `+91 ${norm.slice(0, 5)} ${norm.slice(5)}`;
  }
  return phone;
}
