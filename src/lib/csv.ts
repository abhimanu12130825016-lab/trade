import type {
  AssetClass,
  BackupPayload,
  EmotionTag,
  Trade,
  TradeDirection,
  TradeDraft,
  TradeExit,
  TradingSession,
} from '../types';

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function tradesToCsv(trades: Trade[]): string {
  const headers = [
    'id',
    'instrument',
    'asset_class',
    'direction',
    'status',
    'entry_price',
    'stop_loss',
    'take_profit',
    'exit_price',
    'exit_legs',
    'quantity',
    'contract_multiplier',
    'fees',
    'initial_risk_usd',
    'net_pnl',
    'outcome',
    'opened_at',
    'closed_at',
    'session',
    'setup_tag',
    'emotion',
    'confidence',
    'notes_entry',
    'notes_review',
  ];

  const rows = trades.map((t) =>
    [
      t.id,
      t.instrument,
      t.assetClass,
      t.direction,
      t.status,
      t.entryPrice,
      t.stopLoss,
      t.takeProfit,
      t.exitPrice,
      JSON.stringify(t.exitLegs ?? []),
      t.quantity,
      t.contractMultiplier,
      t.fees,
      t.initialRiskUsd,
      t.netPnl,
      t.outcome,
      t.openedAt,
      t.closedAt,
      t.session,
      t.setupTag,
      t.emotion,
      t.confidence,
      t.notesEntry,
      t.notesReview,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return [headers.join(','), ...rows].join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportBackupJson(payload: BackupPayload): void {
  const stamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(`edgeterminal-backup-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
}

export function exportTradesCsv(trades: Trade[]): void {
  const stamp = new Date().toISOString().slice(0, 10);
  downloadTextFile(`edgeterminal-trades-${stamp}.csv`, tradesToCsv(trades), 'text/csv;charset=utf-8;');
}

export function parseCsvMatrix(raw: string): { headers: string[]; rows: string[][] } {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        lines.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    lines.push(row);
  }

  if (lines.length === 0) return { headers: [], rows: [] };
  return { headers: lines[0], rows: lines.slice(1) };
}

export interface CsvColumnMapping {
  instrument: string;
  direction: string;
  entryPrice: string;
  stopLoss: string;
  takeProfit: string;
  exitPrice: string;
  exitLegs: string;
  quantity: string;
  contractMultiplier: string;
  fees: string;
  netPnl: string;
  openedAt: string;
  closedAt: string;
  setupTag: string;
  session: string;
  assetClass: string;
}

function toNumber(val: string | undefined, fallback = 0): number {
  if (!val) return fallback;
  const cleaned = val.replace(/[$,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function toAssetClass(val: string | undefined, instrument: string): AssetClass {
  const upper = (val ?? '').toUpperCase();
  if (
    upper === 'FOREX' ||
    upper === 'METALS' ||
    upper === 'CRYPTO' ||
    upper === 'INDICES' ||
    upper === 'STOCKS' ||
    upper === 'FUTURES'
  ) {
    return upper;
  }
  const sym = instrument.toUpperCase();
  if (sym.includes('XAU') || sym.includes('XAG')) return 'METALS';
  if (sym.includes('BTC') || sym.includes('ETH') || sym.includes('SOL')) return 'CRYPTO';
  if (sym.includes('NAS') || sym.includes('US30') || sym.includes('SPX')) return 'INDICES';
  if (/^(EUR|GBP|USD|AUD|NZD|CAD|CHF|JPY){2}$/.test(sym)) return 'FOREX';
  return 'STOCKS';
}

function toDirection(val: string | undefined): TradeDirection {
  const u = (val ?? '').toUpperCase();
  if (u.includes('SELL') || u.includes('SHORT')) return 'SHORT';
  return 'LONG';
}

function toSession(val: string | undefined): TradingSession {
  const u = (val ?? '').toLowerCase();
  if (u.includes('asia') || u.includes('tokyo')) return 'Asian';
  if (u.includes('london')) return 'London';
  if (u.includes('off')) return 'Off-Session';
  return 'New York';
}

export function mapCsvRowsToDrafts(
  headers: string[],
  rows: string[][],
  mapping: CsvColumnMapping,
): TradeDraft[] {
  const idx = (col: string): number => (col ? headers.indexOf(col) : -1);

  return rows
    .map((cells): TradeDraft | null => {
      const get = (col: string): string => {
        const i = idx(col);
        return i >= 0 ? (cells[i] ?? '') : '';
      };
      const instrument = get(mapping.instrument).toUpperCase().trim();
      if (!instrument) return null;

      const entryPrice = toNumber(get(mapping.entryPrice), 0);
      if (entryPrice <= 0) return null;

      const stopLossRaw = toNumber(get(mapping.stopLoss), 0);
      const direction = toDirection(get(mapping.direction));
      const stopLoss =
        stopLossRaw > 0
          ? stopLossRaw
          : direction === 'LONG'
            ? Number((entryPrice * 0.99).toFixed(5))
            : Number((entryPrice * 1.01).toFixed(5));

      const tpRaw = get(mapping.takeProfit);
      const exitRaw = get(mapping.exitPrice);
      const exitLegsRaw = get(mapping.exitLegs);
      const pnlRaw = get(mapping.netPnl);
      const openedRaw = get(mapping.openedAt);
      const closedRaw = get(mapping.closedAt);

      const parseDateIso = (str: string, fallback: string): string => {
        if (!str) return fallback;
        const d = new Date(str);
        return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
      };

      const nowIso = new Date().toISOString();
      const openedAt = parseDateIso(openedRaw, nowIso);
      let exitLegs: TradeExit[] = [];
      if (exitLegsRaw.trim()) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(exitLegsRaw) as unknown;
        } catch {
          throw new Error(`Invalid exit_legs JSON in CSV row for ${instrument}.`);
        }
        if (!Array.isArray(parsed)) {
          throw new Error(`exit_legs must be a JSON array in CSV row for ${instrument}.`);
        }
        exitLegs = parsed.map((item, index) => {
          if (
            typeof item !== 'object' ||
            item === null ||
            !('quantity' in item) ||
            !('price' in item) ||
            typeof item.quantity !== 'number' ||
            typeof item.price !== 'number' ||
            !Number.isFinite(item.quantity) ||
            !Number.isFinite(item.price) ||
            item.quantity <= 0 ||
            item.price <= 0
          ) {
            throw new Error(`Invalid exit fill ${index + 1} in CSV row for ${instrument}.`);
          }
          return { quantity: item.quantity, price: item.price };
        });
      }
      const hasExit = exitLegs.length > 0 || Boolean(exitRaw) || Boolean(pnlRaw);
      const closedAt = hasExit ? parseDateIso(closedRaw, openedAt) : null;

      return {
        instrument,
        assetClass: toAssetClass(get(mapping.assetClass), instrument),
        direction,
        entryPrice,
        stopLoss,
        takeProfit: tpRaw ? toNumber(tpRaw, 0) || null : null,
        exitPrice: exitRaw ? toNumber(exitRaw, 0) || null : null,
        exitLegs,
        quantity: Math.max(0.0001, toNumber(get(mapping.quantity), 1)),
        contractMultiplier: Math.max(0.0001, toNumber(get(mapping.contractMultiplier), 1)),
        fees: Math.max(0, toNumber(get(mapping.fees), 0)),
        initialRiskUsd: null,
        manualPnlOverride: pnlRaw !== '' ? toNumber(pnlRaw, 0) : null,
        status: hasExit ? 'CLOSED' : 'OPEN',
        openedAt,
        closedAt,
        session: toSession(get(mapping.session)),
        setupTag: get(mapping.setupTag) || 'Imported',
        emotion: 'Calm' as EmotionTag,
        confidence: 3,
        screenshotUrl: null,
        notesEntry: 'Imported via CSV',
        notesReview: '',
      };
    })
    .filter((d): d is TradeDraft => d !== null);
}
