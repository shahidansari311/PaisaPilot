export interface CurrencyInfo {
  code: string;
  symbol: string;
  locale: string;
  label: string;
}

export const SUPPORTED_CURRENCIES: CurrencyInfo[] = [
  { code: 'INR', symbol: '₹', locale: 'en-IN', label: 'Indian Rupee (₹)' },
  { code: 'USD', symbol: '$', locale: 'en-US', label: 'US Dollar ($)' },
  { code: 'EUR', symbol: '€', locale: 'de-DE', label: 'Euro (€)' },
  { code: 'GBP', symbol: '£', locale: 'en-GB', label: 'British Pound (£)' },
  { code: 'AED', symbol: 'د.إ', locale: 'en-AE', label: 'UAE Dirham (AED)' },
  { code: 'SGD', symbol: 'S$', locale: 'en-SG', label: 'Singapore Dollar (S$)' },
  { code: 'THB', symbol: '฿', locale: 'th-TH', label: 'Thai Baht (฿)' },
];

export function getCurrencyInfo(code: string = 'INR'): CurrencyInfo {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) || SUPPORTED_CURRENCIES[0];
}

export function formatMoney(amount: number, currencyCode: string = 'INR', decimals: number = 0): string {
  const info = getCurrencyInfo(currencyCode);
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString(info.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals > 0 ? decimals : 2,
  });
  return `${amount < 0 ? '-' : ''}${info.symbol}${formatted}`;
}
