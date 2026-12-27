import type { AssetClass } from '../types';

export interface MultiplierPreset {
  id: string;
  label: string;
  multiplier: number;
  assetClass: AssetClass;
  hint: string;
}

export const MULTIPLIER_PRESETS: MultiplierPreset[] = [
  {
    id: 'crypto-stock',
    label: 'Crypto / Stocks (1x)',
    multiplier: 1,
    assetClass: 'CRYPTO',
    hint: '1 unit = 1 coin or 1 share',
  },
  {
    id: 'xauusd',
    label: 'XAUUSD Std Lot (100)',
    multiplier: 100,
    assetClass: 'METALS',
    hint: '1 lot = 100 troy oz',
  },
  {
    id: 'fx-std',
    label: 'FX Std Lot (100,000)',
    multiplier: 100000,
    assetClass: 'FOREX',
    hint: '1 lot = 100,000 units',
  },
  {
    id: 'fx-mini',
    label: 'FX Mini Lot (10,000)',
    multiplier: 10000,
    assetClass: 'FOREX',
    hint: '1 mini lot = 10,000 units',
  },
  {
    id: 'index-cfd',
    label: 'Index CFD (1x)',
    multiplier: 1,
    assetClass: 'INDICES',
    hint: '$1 per point per contract',
  },
  {
    id: 'nq-futures',
    label: 'NQ Futures (20x)',
    multiplier: 20,
    assetClass: 'FUTURES',
    hint: '$20 per index point',
  },
  {
    id: 'es-futures',
    label: 'ES Futures (50x)',
    multiplier: 50,
    assetClass: 'FUTURES',
    hint: '$50 per index point',
  },
];

export interface QuickInstrument {
  symbol: string;
  assetClass: AssetClass;
  defaultMultiplier: number;
  decimals: number;
}

export const QUICK_INSTRUMENTS: QuickInstrument[] = [
  { symbol: 'XAUUSD', assetClass: 'METALS', defaultMultiplier: 100, decimals: 2 },
  { symbol: 'BTCUSD', assetClass: 'CRYPTO', defaultMultiplier: 1, decimals: 1 },
  { symbol: 'EURUSD', assetClass: 'FOREX', defaultMultiplier: 100000, decimals: 5 },
  { symbol: 'NAS100', assetClass: 'INDICES', defaultMultiplier: 1, decimals: 1 },
  { symbol: 'GBPUSD', assetClass: 'FOREX', defaultMultiplier: 100000, decimals: 5 },
  { symbol: 'ETHUSD', assetClass: 'CRYPTO', defaultMultiplier: 1, decimals: 2 },
  { symbol: 'US30', assetClass: 'INDICES', defaultMultiplier: 1, decimals: 1 },
  { symbol: 'NVDA', assetClass: 'STOCKS', defaultMultiplier: 1, decimals: 2 },
];

export function inferAssetPreset(symbol: string): QuickInstrument | undefined {
  const normalized = symbol.trim().toUpperCase();
  return QUICK_INSTRUMENTS.find((q) => q.symbol === normalized);
}
