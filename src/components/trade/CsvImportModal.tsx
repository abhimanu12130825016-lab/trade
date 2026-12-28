import { useState, type ChangeEvent } from 'react';
import { Upload, X } from 'lucide-react';
import {
  mapCsvRowsToDrafts,
  parseCsvMatrix,
  type CsvColumnMapping,
} from '../../lib/csv';
import { useApp } from '../../state/appStore';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
}

const EMPTY_MAPPING: CsvColumnMapping = {
  instrument: '',
  direction: '',
  entryPrice: '',
  stopLoss: '',
  takeProfit: '',
  exitPrice: '',
  exitLegs: '',
  quantity: '',
  contractMultiplier: '',
  fees: '',
  netPnl: '',
  openedAt: '',
  closedAt: '',
  setupTag: '',
  session: '',
  assetClass: '',
};

const MAPPING_FIELDS: Array<{ key: keyof CsvColumnMapping; label: string; required?: boolean }> = [
  { key: 'instrument', label: 'Instrument / Symbol', required: true },
  { key: 'direction', label: 'Direction (Buy/Sell/Long/Short)' },
  { key: 'entryPrice', label: 'Entry Price', required: true },
  { key: 'stopLoss', label: 'Stop Loss' },
  { key: 'takeProfit', label: 'Take Profit' },
  { key: 'exitPrice', label: 'Exit Price' },
  { key: 'exitLegs', label: 'Exit Fills (JSON)' },
  { key: 'quantity', label: 'Quantity / Lots' },
  { key: 'contractMultiplier', label: 'Contract Multiplier' },
  { key: 'fees', label: 'Fees / Commission' },
  { key: 'netPnl', label: 'Net PnL (override)' },
  { key: 'openedAt', label: 'Opened At' },
  { key: 'closedAt', label: 'Closed At' },
  { key: 'setupTag', label: 'Setup Tag' },
  { key: 'session', label: 'Session' },
  { key: 'assetClass', label: 'Asset Class' },
];

function guessColumn(headers: string[], candidates: string[]): string {
  for (const cand of candidates) {
    const match = headers.find((h) => h.toLowerCase().replace(/[\s_-]/g, '').includes(cand));
    if (match) return match;
  }
  return '';
}

export function CsvImportModal({ open, onClose }: CsvImportModalProps) {
  const { importTrades, notify } = useApp();
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<CsvColumnMapping>(EMPTY_MAPPING);
  const [importing, setImporting] = useState(false);

  if (!open) return null;

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvMatrix(text);
    setHeaders(parsed.headers);
    setRows(parsed.rows);
    setMapping({
      instrument: guessColumn(parsed.headers, ['instrument', 'symbol', 'pair', 'ticker']),
      direction: guessColumn(parsed.headers, ['direction', 'type', 'side']),
      entryPrice: guessColumn(parsed.headers, ['entryprice', 'openprice', 'entry']),
      stopLoss: guessColumn(parsed.headers, ['stoploss', 'sl']),
      takeProfit: guessColumn(parsed.headers, ['takeprofit', 'tp']),
      exitPrice: guessColumn(parsed.headers, ['exitprice', 'closeprice', 'exit']),
      exitLegs: guessColumn(parsed.headers, ['exitlegs', 'exitfills']),
      quantity: guessColumn(parsed.headers, ['quantity', 'volume', 'lots', 'size']),
      contractMultiplier: guessColumn(parsed.headers, ['multiplier', 'contract']),
      fees: guessColumn(parsed.headers, ['fees', 'commission']),
      netPnl: guessColumn(parsed.headers, ['netpnl', 'profit', 'pnl']),
      openedAt: guessColumn(parsed.headers, ['openedat', 'opentime', 'date']),
      closedAt: guessColumn(parsed.headers, ['closedat', 'closetime']),
      setupTag: guessColumn(parsed.headers, ['setup', 'strategy']),
      session: guessColumn(parsed.headers, ['session']),
      assetClass: guessColumn(parsed.headers, ['assetclass', 'class']),
    });
    e.target.value = '';
  };

  const handleImport = async () => {
    if (!mapping.instrument || !mapping.entryPrice) {
      notify('Map at least Instrument and Entry Price columns.', 'error');
      return;
    }
    setImporting(true);
    try {
      const drafts = mapCsvRowsToDrafts(headers, rows, mapping);
      if (drafts.length === 0) {
        notify('No valid trade rows found with this column mapping.', 'error');
        return;
      }
      await importTrades(drafts);
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Trade import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-hairline bg-panel shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-text-primary">Import Trades from CSV</h2>
            <p className="text-[11px] text-text-muted">
              Supports EdgeTerminal exports, MT5 statements, and custom broker spreadsheets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-text-muted hover:bg-elevated hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-hairline bg-obsidian px-4 py-6 text-center transition hover:border-cyan-accent/60">
            <Upload className="h-5 w-5 text-cyan-accent" />
            <div className="text-xs font-medium text-text-primary">
              {headers.length > 0
                ? `Loaded ${rows.length} rows (${headers.length} columns) — click to replace`
                : 'Select a .csv file to map columns'}
            </div>
            <input type="file" accept=".csv,text/csv" onChange={(e) => void handleFile(e)} className="hidden" />
          </label>

          {headers.length > 0 && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {MAPPING_FIELDS.map((f) => (
                <div key={f.key} className="flex flex-col gap-1">
                  <label className="text-[11px] text-text-muted">
                    {f.label} {f.required && <span className="text-cyan-accent">*</span>}
                  </label>
                  <select
                    value={mapping[f.key]}
                    onChange={(e) =>
                      setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                    className="rounded-lg border border-hairline bg-obsidian px-2.5 py-1.5 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                  >
                    <option value="">— Skip —</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-hairline px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-hairline bg-elevated px-3.5 py-1.5 text-xs font-medium text-text-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={headers.length === 0 || importing}
            onClick={() => void handleImport()}
            className="rounded-lg bg-cyan-accent px-4 py-1.5 text-xs font-semibold text-obsidian transition hover:brightness-110 disabled:opacity-40"
          >
            {importing ? 'Importing…' : `Import ${rows.length} Rows`}
          </button>
        </div>
      </div>
    </div>
  );
}
