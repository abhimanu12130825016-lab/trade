import type { BaseCurrency } from '../types';

const CURRENCY_LOCALE: Record<BaseCurrency, string> = {
  USD: 'en-US',
  EUR: 'en-IE',
  GBP: 'en-GB',
  INR: 'en-IN',
};

export function formatCurrency(
  value: number,
  currency: BaseCurrency = 'USD',
  options?: { signed?: boolean; compact?: boolean; decimals?: number },
): string {
  const decimals = options?.decimals ?? (Math.abs(value) >= 1000 ? 0 : 2);
  const absFormatted = new Intl.NumberFormat(CURRENCY_LOCALE[currency], {
    style: 'currency',
    currency,
    notation: options?.compact ? 'compact' : 'standard',
    minimumFractionDigits: options?.compact ? 0 : decimals,
    maximumFractionDigits: options?.compact ? 1 : decimals,
  }).format(Math.abs(value));

  if (options?.signed) {
    if (value > 0) return `+${absFormatted}`;
    if (value < 0) return `-${absFormatted}`;
    return absFormatted;
  }
  return value < 0 ? `-${absFormatted}` : absFormatted;
}

export function formatPercent(value: number | null, options?: { signed?: boolean; decimals?: number }): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const decimals = options?.decimals ?? 1;
  const formatted = `${Math.abs(value).toFixed(decimals)}%`;
  if (options?.signed) {
    if (value > 0) return `+${formatted}`;
    if (value < 0) return `-${formatted}`;
  }
  return value < 0 ? `-${formatted}` : formatted;
}

export function formatR(value: number | null, options?: { signed?: boolean }): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value).toFixed(2);
  if (options?.signed === false) {
    return `${value < 0 ? '-' : ''}${abs}R`;
  }
  if (value > 0) return `+${abs}R`;
  if (value < 0) return `-${abs}R`;
  return `0.00R`;
}

export function formatPrice(value: number | null, instrument?: string): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const upper = (instrument ?? '').toUpperCase();
  if (upper.includes('JPY')) return value.toFixed(3);
  if (/^(EUR|GBP|AUD|NZD|USD)(USD|CAD|CHF|GBP|AUD|NZD)$/.test(upper)) return value.toFixed(5);
  if (upper.includes('BTC') || upper.includes('NAS') || upper.includes('US30')) return value.toFixed(1);
  return value.toFixed(2);
}

export function formatProfitFactor(value: number | null, isInfinite: boolean): string {
  if (isInfinite) return '∞';
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toFixed(2);
}
