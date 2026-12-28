import { useEffect, useMemo, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { format } from 'date-fns';
import {
  AlertTriangle,
  Ban,
  Check,
  Image as ImageIcon,
  Minus,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { computeTradeMetrics, validateTradeSanity } from '../../lib/analytics';
import { formatCurrency, formatPrice, formatR } from '../../lib/format';
import {
  inferAssetPreset,
  MULTIPLIER_PRESETS,
  QUICK_INSTRUMENTS,
} from '../../lib/multipliers';
import { useApp } from '../../state/appStore';
import type {
  AssetClass,
  EmotionTag,
  RuleCheckStatus,
  TradeDirection,
  TradeExit,
  TradeStatus,
  TradingSession,
} from '../../types';
import { Badge } from '../ui/Badge';

const ASSET_CLASSES: AssetClass[] = [
  'METALS',
  'CRYPTO',
  'FOREX',
  'INDICES',
  'STOCKS',
  'FUTURES',
];

const SESSIONS: TradingSession[] = ['Asian', 'London', 'New York', 'Off-Session'];
const EMOTIONS: EmotionTag[] = [
  'Calm',
  'Confident',
  'Disciplined',
  'Anxious',
  'FOMO',
  'Revenge',
  'Greedy',
  'Hesitant',
];

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return format(new Date(), "yyyy-MM-dd'T'HH:mm");
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return format(new Date(), "yyyy-MM-dd'T'HH:mm");
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

function parseOptionalNumber(raw: string): number | null {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function datetimeInputToIso(raw: string): string | null {
  if (!raw.trim()) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

interface ExitLegInput {
  quantity: string;
  price: string;
}

export function TradeDrawer() {
  const {
    drawerOpen,
    editingTrade,
    closeTradeDrawer,
    profile,
    rules,
    tradeRuleChecks,
    saveTrade,
    uploadScreenshot,
    notify,
  } = useApp();

  const activeRules = useMemo(
    () => rules.filter((r) => r.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [rules],
  );

  const [instrument, setInstrument] = useState('XAUUSD');
  const [assetClass, setAssetClass] = useState<AssetClass>('METALS');
  const [direction, setDirection] = useState<TradeDirection>('LONG');
  const [status, setStatus] = useState<TradeStatus>('CLOSED');
  const [entryPrice, setEntryPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [exitLegInputs, setExitLegInputs] = useState<ExitLegInput[]>([
    { quantity: '0.25', price: '' },
  ]);
  const [quantity, setQuantity] = useState('1');
  const [contractMultiplier, setContractMultiplier] = useState('100');
  const [fees, setFees] = useState('0');
  const [initialRiskOverride, setInitialRiskOverride] = useState('');
  const [manualPnlOverride, setManualPnlOverride] = useState('');
  const [openedAt, setOpenedAt] = useState(() => format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [closedAt, setClosedAt] = useState(() => format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [session, setSession] = useState<TradingSession>('New York');
  const [setupTag, setSetupTag] = useState('');
  const [emotion, setEmotion] = useState<EmotionTag>('Calm');
  const [confidence, setConfidence] = useState(4);
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [notesEntry, setNotesEntry] = useState('');
  const [notesReview, setNotesReview] = useState('');
  const [ruleMap, setRuleMap] = useState<Record<string, RuleCheckStatus>>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    setFormError(null);

    if (editingTrade) {
      setInstrument(editingTrade.instrument);
      setAssetClass(editingTrade.assetClass);
      setDirection(editingTrade.direction);
      setStatus(editingTrade.status);
      setEntryPrice(String(editingTrade.entryPrice));
      setStopLoss(String(editingTrade.stopLoss));
      setTakeProfit(editingTrade.takeProfit !== null ? String(editingTrade.takeProfit) : '');
      setQuantity(String(editingTrade.quantity));
      setExitLegInputs(
        editingTrade.exitLegs?.length
          ? editingTrade.exitLegs.map((leg) => ({
              quantity: String(leg.quantity),
              price: String(leg.price),
            }))
          : [
              {
                quantity: String(editingTrade.quantity),
                price: editingTrade.exitPrice !== null ? String(editingTrade.exitPrice) : '',
              },
            ],
      );
      setContractMultiplier(String(editingTrade.contractMultiplier));
      setFees(String(editingTrade.fees));
      setInitialRiskOverride(
        editingTrade.initialRiskUsd !== null ? String(editingTrade.initialRiskUsd) : '',
      );
      setManualPnlOverride(
        editingTrade.manualPnlOverride !== null ? String(editingTrade.manualPnlOverride) : '',
      );
      setOpenedAt(toLocalDatetimeInput(editingTrade.openedAt));
      setClosedAt(toLocalDatetimeInput(editingTrade.closedAt ?? editingTrade.openedAt));
      setSession(editingTrade.session);
      setSetupTag(editingTrade.setupTag);
      setEmotion(editingTrade.emotion);
      setConfidence(editingTrade.confidence);
      setScreenshotUrl(editingTrade.screenshotUrl ?? '');
      setNotesEntry(editingTrade.notesEntry);
      setNotesReview(editingTrade.notesReview);

      const initialMap: Record<string, RuleCheckStatus> = {};
      for (const r of activeRules) {
        const existing = tradeRuleChecks.find(
          (c) => c.tradeId === editingTrade.id && c.ruleId === r.id,
        );
        initialMap[r.id] = existing?.status ?? 'SKIPPED';
      }
      setRuleMap(initialMap);
    } else {
      const nowStr = format(new Date(), "yyyy-MM-dd'T'HH:mm");
      setInstrument('XAUUSD');
      setAssetClass('METALS');
      setDirection('LONG');
      setStatus('CLOSED');
      setEntryPrice('');
      setStopLoss('');
      setTakeProfit('');
      setQuantity('0.25');
      setExitLegInputs([{ quantity: '0.25', price: '' }]);
      setContractMultiplier('100');
      setFees('0');
      setInitialRiskOverride('');
      setManualPnlOverride('');
      setOpenedAt(nowStr);
      setClosedAt(nowStr);
      setSession('New York');
      setSetupTag('');
      setEmotion('Calm');
      setConfidence(4);
      setScreenshotUrl('');
      setNotesEntry('');
      setNotesReview('');

      const initialMap: Record<string, RuleCheckStatus> = {};
      for (const r of activeRules) initialMap[r.id] = 'FOLLOWED';
      setRuleMap(initialMap);
    }
  }, [drawerOpen, editingTrade, activeRules, tradeRuleChecks]);

  const currency = profile?.baseCurrency ?? 'USD';
  const balance = profile?.startingBalance ?? 10000;
  const defaultRiskPct = profile?.defaultRiskPct ?? 1;
  const beToleranceUsd = profile?.beToleranceUsd ?? 2;

  const entryNum = Number(entryPrice) || 0;
  const slNum = Number(stopLoss) || 0;
  const tpNum = parseOptionalNumber(takeProfit);
  const qtyNum = Math.max(0, Number(quantity) || 0);
  const multNum = Math.max(0.0001, Number(contractMultiplier) || 1);
  const feesNum = Math.max(0, Number(fees) || 0);
  const riskOvNum = parseOptionalNumber(initialRiskOverride);
  const pnlOvNum = parseOptionalNumber(manualPnlOverride);
  const parsedExitLegs: TradeExit[] = exitLegInputs.flatMap((leg) => {
    const legQuantity = parseOptionalNumber(leg.quantity);
    const legPrice = parseOptionalNumber(leg.price);
    return legQuantity !== null && legQuantity > 0 && legPrice !== null && legPrice > 0
      ? [{ quantity: legQuantity, price: legPrice }]
      : [];
  });
  const filledExitQuantity = parsedExitLegs.reduce((sum, leg) => sum + leg.quantity, 0);

  const updateExitLeg = (index: number, patch: Partial<ExitLegInput>) => {
    setExitLegInputs((previous) =>
      previous.map((leg, legIndex) => (legIndex === index ? { ...leg, ...patch } : leg)),
    );
  };

  const liveCalc = useMemo(
    () =>
      computeTradeMetrics({
        direction,
        entryPrice: entryNum,
        stopLoss: slNum,
        takeProfit: tpNum,
        exitPrice: null,
        exitLegs: status === 'CLOSED' ? parsedExitLegs : [],
        quantity: qtyNum,
        contractMultiplier: multNum,
        fees: feesNum,
        initialRiskUsdOverride: riskOvNum,
        manualPnlOverride: status === 'CLOSED' ? pnlOvNum : null,
        beToleranceUsd,
      }),
    [
      direction,
      entryNum,
      slNum,
      tpNum,
      exitLegInputs,
      status,
      qtyNum,
      multNum,
      feesNum,
      riskOvNum,
      pnlOvNum,
      beToleranceUsd,
    ],
  );

  const warnings = useMemo(
    () =>
      validateTradeSanity({
        direction,
        entryPrice: entryNum,
        stopLoss: slNum,
        takeProfit: tpNum,
        initialRiskUsd: liveCalc.initialRiskUsd,
        accountBalance: balance,
        defaultRiskPct,
      }),
    [direction, entryNum, slNum, tpNum, liveCalc.initialRiskUsd, balance, defaultRiskPct],
  );

  if (!drawerOpen) return null;

  const applyQuickInstrument = (symbol: string) => {
    setInstrument(symbol);
    const preset = inferAssetPreset(symbol);
    if (preset) {
      setAssetClass(preset.assetClass);
      setContractMultiplier(String(preset.defaultMultiplier));
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const url = await uploadScreenshot(file);
      setScreenshotUrl(url);
      notify('Chart screenshot attached.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Screenshot upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const onDropFile = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void handleFileUpload(file);
    }
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFileUpload(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!instrument.trim()) {
      setFormError('Instrument symbol is required.');
      return;
    }
    const openedAtIso = datetimeInputToIso(openedAt);
    if (!openedAtIso) {
      setFormError('Opened At must be a valid date and time.');
      return;
    }
    const closedAtIso =
      status === 'CLOSED' ? datetimeInputToIso(closedAt || openedAt) : null;
    if (status === 'CLOSED' && !closedAtIso) {
      setFormError('Closed At must be a valid date and time.');
      return;
    }
    if (entryNum <= 0 || slNum <= 0) {
      setFormError('Entry Price and Stop Loss must be greater than 0.');
      return;
    }
    if (qtyNum <= 0) {
      setFormError('Quantity / Lots must be greater than 0.');
      return;
    }
    if (status === 'CLOSED') {
      const incompleteExit = exitLegInputs.some((leg) => {
        const hasQuantity = leg.quantity.trim() !== '';
        const hasPrice = leg.price.trim() !== '';
        if (!hasQuantity && !hasPrice) return false;
        const legQuantity = parseOptionalNumber(leg.quantity);
        const legPrice = parseOptionalNumber(leg.price);
        return legQuantity === null || legQuantity <= 0 || legPrice === null || legPrice <= 0;
      });
      if (incompleteExit) {
        setFormError('Each exit fill needs a quantity and a price greater than 0.');
        return;
      }
      if (parsedExitLegs.length === 0 && pnlOvNum === null) {
        setFormError('Add at least one exit fill or provide a Manual Net PnL Override.');
        return;
      }
      if (
        parsedExitLegs.length > 0 &&
        Math.abs(filledExitQuantity - qtyNum) > Math.max(0.0000001, qtyNum * 0.000001)
      ) {
        setFormError(`Exit quantities must total the position size (${qtyNum}).`);
        return;
      }
    }

    setSubmitting(true);
    try {
      await saveTrade({
        id: editingTrade?.id,
        instrument: instrument.trim().toUpperCase(),
        assetClass,
        direction,
        status,
        entryPrice: entryNum,
        stopLoss: slNum,
        takeProfit: tpNum,
        exitPrice: status === 'CLOSED' ? liveCalc.averageExitPrice : null,
        exitLegs: status === 'CLOSED' ? parsedExitLegs : [],
        quantity: qtyNum,
        contractMultiplier: multNum,
        fees: feesNum,
        initialRiskUsd: riskOvNum,
        manualPnlOverride: status === 'CLOSED' ? pnlOvNum : null,
        openedAt: openedAtIso,
        closedAt: closedAtIso,
        session,
        setupTag,
        emotion,
        confidence,
        screenshotUrl: screenshotUrl.trim() || null,
        notesEntry,
        notesReview,
        ruleChecks: activeRules.map((r) => ({
          ruleId: r.id,
          status: ruleMap[r.id] ?? 'SKIPPED',
        })),
      });
      closeTradeDrawer();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save trade.');
    } finally {
      setSubmitting(false);
    }
  };

  const riskPct = balance > 0 ? (liveCalc.initialRiskUsd / balance) * 100 : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={closeTradeDrawer} aria-hidden="true" />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-hairline bg-panel shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-sm font-bold text-text-primary">
              {editingTrade ? `Edit Trade · ${editingTrade.instrument}` : 'Log Trade (<30s Entry)'}
            </h2>
            <p className="text-[11px] text-text-muted">
              Real-time R:R, dollar risk, and rule compliance checks.
            </p>
          </div>
          <button
            type="button"
            onClick={closeTradeDrawer}
            className="rounded-lg p-1.5 text-text-muted transition hover:bg-elevated hover:text-text-primary"
            aria-label="Close trade drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            {formError && (
              <div className="rounded-lg border border-loss/40 bg-loss/10 px-3 py-2 text-xs text-loss">
                {formError}
              </div>
            )}

            {/* Live Calculation Card */}
            <div className="rounded-xl border border-cyan-accent/30 bg-obsidian p-3.5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-text-muted">
                    Calculated Risk
                  </div>
                  <div className="tabular-nums-mono mt-0.5 text-sm font-bold text-amber-warn">
                    {formatCurrency(liveCalc.initialRiskUsd, currency)}
                  </div>
                  <div className="tabular-nums-mono text-[10px] text-text-muted">
                    {riskPct.toFixed(2)}% of bal
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-text-muted">
                    Planned R:R
                  </div>
                  <div className="tabular-nums-mono mt-0.5 text-sm font-bold text-cyan-accent">
                    {liveCalc.plannedRR !== null ? `1 : ${liveCalc.plannedRR.toFixed(2)}` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-text-muted">
                    Live Net PnL
                  </div>
                  <div
                    className={`tabular-nums-mono mt-0.5 text-sm font-bold ${
                      liveCalc.netPnl === null
                        ? 'text-text-muted'
                        : liveCalc.netPnl > 0
                          ? 'text-profit'
                          : liveCalc.netPnl < 0
                            ? 'text-loss'
                            : 'text-text-primary'
                    }`}
                  >
                    {liveCalc.netPnl !== null
                      ? formatCurrency(liveCalc.netPnl, currency, { signed: true })
                      : 'OPEN'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-text-muted">
                    Weighted Realized R / Outcome
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="tabular-nums-mono text-sm font-bold text-text-primary">
                      {formatR(liveCalc.realizedR)}
                    </span>
                    {liveCalc.outcome && (
                      <Badge
                        tone={
                          liveCalc.outcome === 'WIN'
                            ? 'profit'
                            : liveCalc.outcome === 'LOSS'
                              ? 'loss'
                              : 'neutral'
                        }
                      >
                        {liveCalc.outcome}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {warnings.length > 0 && (
                <div className="mt-3 space-y-1 border-t border-hairline pt-2.5">
                  {warnings.map((w) => (
                    <div
                      key={w.code}
                      className={`flex items-center gap-1.5 text-[11px] ${
                        w.severity === 'error' ? 'text-loss' : 'text-amber-warn'
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span>{w.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Instrument Pills */}
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-text-muted">
                Quick Instrument
              </label>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_INSTRUMENTS.map((q) => (
                  <button
                    key={q.symbol}
                    type="button"
                    onClick={() => applyQuickInstrument(q.symbol)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                      instrument.toUpperCase() === q.symbol
                        ? 'border-cyan-accent bg-cyan-accent/15 text-cyan-accent'
                        : 'border-hairline bg-elevated text-text-muted hover:text-text-primary'
                    }`}
                  >
                    {q.symbol}
                  </button>
                ))}
              </div>
            </div>

            {/* Core identifiers */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Symbol</label>
                <input
                  type="text"
                  required
                  value={instrument}
                  onChange={(e) => setInstrument(e.target.value.toUpperCase())}
                  className="tabular-nums-mono w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Asset Class</label>
                <select
                  value={assetClass}
                  onChange={(e) => setAssetClass(e.target.value as AssetClass)}
                  className="w-full rounded-lg border border-hairline bg-obsidian px-2 py-2 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                >
                  {ASSET_CLASSES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Direction</label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-obsidian p-0.5 border border-hairline">
                  {(['LONG', 'SHORT'] as TradeDirection[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDirection(d)}
                      className={`rounded-md py-1.5 text-[11px] font-bold transition ${
                        direction === d
                          ? d === 'LONG'
                            ? 'bg-profit/20 text-profit'
                            : 'bg-loss/20 text-loss'
                          : 'text-text-muted'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Status</label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-obsidian p-0.5 border border-hairline">
                  {(['CLOSED', 'OPEN'] as TradeStatus[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatus(s)}
                      className={`rounded-md py-1.5 text-[11px] font-semibold transition ${
                        status === s ? 'bg-cyan-accent/20 text-cyan-accent' : 'text-text-muted'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Prices */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Entry Price *</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  placeholder="2650.00"
                  className="tabular-nums-mono w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Stop Loss *</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  placeholder="2642.00"
                  className="tabular-nums-mono w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-loss focus:border-loss focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Take Profit</label>
                <input
                  type="number"
                  step="any"
                  value={takeProfit}
                  onChange={(e) => setTakeProfit(e.target.value)}
                  placeholder="2670.00"
                  className="tabular-nums-mono w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-profit focus:border-profit focus:outline-none"
                />
              </div>
            </div>

            {/* Exit executions */}
            {status === 'CLOSED' && (
              <div className="space-y-2 rounded-xl border border-hairline bg-elevated/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium text-text-primary">Exit executions</div>
                    <div className="tabular-nums-mono text-[10px] text-text-muted">
                      Filled {filledExitQuantity} / {qtyNum} · Avg exit{' '}
                      {liveCalc.averageExitPrice !== null
                        ? formatPrice(liveCalc.averageExitPrice, instrument)
                        : '—'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExitLegInputs((previous) => [...previous, { quantity: '', price: '' }])}
                    className="inline-flex items-center gap-1 rounded-md border border-hairline bg-obsidian px-2 py-1 text-[10px] font-medium text-cyan-accent hover:border-cyan-accent/50"
                  >
                    <Plus className="h-3 w-3" /> Add exit
                  </button>
                </div>
                <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-[10px] text-text-muted">
                  <span>Quantity</span>
                  <span>Exit price</span>
                  <span className="w-7" />
                </div>
                {exitLegInputs.map((leg, index) => (
                  <div key={index} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={leg.quantity}
                      onChange={(e) => updateExitLeg(index, { quantity: e.target.value })}
                      aria-label={`Exit ${index + 1} quantity`}
                      placeholder="Qty"
                      className="tabular-nums-mono min-w-0 rounded-md border border-hairline bg-obsidian px-2 py-1.5 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={leg.price}
                      onChange={(e) => updateExitLeg(index, { price: e.target.value })}
                      aria-label={`Exit ${index + 1} price`}
                      placeholder="Price"
                      className="tabular-nums-mono min-w-0 rounded-md border border-hairline bg-obsidian px-2 py-1.5 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setExitLegInputs((previous) =>
                          previous.length > 1 ? previous.filter((_, legIndex) => legIndex !== index) : previous,
                        )
                      }
                      disabled={exitLegInputs.length === 1}
                      className="rounded-md p-1.5 text-text-muted hover:text-loss disabled:opacity-30"
                      aria-label={`Remove exit ${index + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {parsedExitLegs.length > 0 && (
                  <p className="tabular-nums-mono text-[10px] text-text-muted">
                    Average realized R:{' '}
                    {liveCalc.realizedR !== null ? `${liveCalc.realizedR.toFixed(2)}R` : '—'}
                  </p>
                )}
              </div>
            )}

            {/* Sizing & Multipliers */}
            <div className="space-y-2 rounded-xl border border-hairline bg-elevated/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-text-muted">
                  Position Sizing & Contract Multiplier
                </span>
                <div className="flex flex-wrap gap-1">
                  {MULTIPLIER_PRESETS.slice(0, 4).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setContractMultiplier(String(p.multiplier))}
                      className="rounded border border-hairline bg-obsidian px-1.5 py-0.5 text-[10px] text-text-muted transition hover:border-cyan-accent/50 hover:text-cyan-accent"
                      title={p.hint}
                    >
                      {p.label.split(' ')[0]} {p.multiplier}×
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <div>
                  <label className="mb-1 block text-[10px] text-text-muted">Qty / Lots</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={quantity}
                    onChange={(e) => {
                      const nextQuantity = e.target.value;
                      setQuantity(nextQuantity);
                      setExitLegInputs((previous) => {
                        if (
                          previous.length === 1 &&
                          Number(previous[0].quantity) === qtyNum
                        ) {
                          return [{ ...previous[0], quantity: nextQuantity }];
                        }
                        return previous;
                      });
                    }}
                    className="tabular-nums-mono w-full rounded-md border border-hairline bg-obsidian px-2 py-1.5 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-text-muted">Multiplier</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={contractMultiplier}
                    onChange={(e) => setContractMultiplier(e.target.value)}
                    className="tabular-nums-mono w-full rounded-md border border-hairline bg-obsidian px-2 py-1.5 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-text-muted">Fees ({currency})</label>
                  <input
                    type="number"
                    step="any"
                    value={fees}
                    onChange={(e) => setFees(e.target.value)}
                    className="tabular-nums-mono w-full rounded-md border border-hairline bg-obsidian px-2 py-1.5 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-text-muted">Risk Override</label>
                  <input
                    type="number"
                    step="any"
                    value={initialRiskOverride}
                    onChange={(e) => setInitialRiskOverride(e.target.value)}
                    placeholder="Auto"
                    className="tabular-nums-mono w-full rounded-md border border-hairline bg-obsidian px-2 py-1.5 text-xs text-text-primary placeholder:text-text-muted/50 focus:border-cyan-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-text-muted">PnL Override</label>
                  <input
                    type="number"
                    step="any"
                    disabled={status === 'OPEN'}
                    value={manualPnlOverride}
                    onChange={(e) => setManualPnlOverride(e.target.value)}
                    placeholder="Auto"
                    className="tabular-nums-mono w-full rounded-md border border-hairline bg-obsidian px-2 py-1.5 text-xs text-text-primary placeholder:text-text-muted/50 focus:border-cyan-accent focus:outline-none disabled:opacity-40"
                  />
                </div>
              </div>
            </div>

            {/* Timing, Session, Setup */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Opened At</label>
                <input
                  type="datetime-local"
                  value={openedAt}
                  onChange={(e) => setOpenedAt(e.target.value)}
                  className="tabular-nums-mono w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Closed At</label>
                <input
                  type="datetime-local"
                  disabled={status === 'OPEN'}
                  value={closedAt}
                  onChange={(e) => setClosedAt(e.target.value)}
                  className="tabular-nums-mono w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary focus:border-cyan-accent focus:outline-none disabled:opacity-40"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Session</label>
                <select
                  value={session}
                  onChange={(e) => setSession(e.target.value as TradingSession)}
                  className="w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                >
                  {SESSIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Setup / Strategy Tag</label>
                <input
                  type="text"
                  value={setupTag}
                  onChange={(e) => setSetupTag(e.target.value)}
                  placeholder="e.g. Liquidity Sweep, OB Retest"
                  className="w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary placeholder:text-text-muted/60 focus:border-cyan-accent focus:outline-none"
                />
              </div>
            </div>

            {/* Emotion & Confidence */}
            <div className="space-y-2.5">
              <div>
                <label className="mb-1.5 block text-[11px] text-text-muted">Emotion State</label>
                <div className="flex flex-wrap gap-1.5">
                  {EMOTIONS.map((em) => {
                    const isTilt =
                      em === 'FOMO' || em === 'Revenge' || em === 'Greedy' || em === 'Anxious' || em === 'Hesitant';
                    const active = emotion === em;
                    return (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setEmotion(em)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                          active
                            ? isTilt
                              ? 'border-loss bg-loss/15 text-loss'
                              : 'border-profit bg-profit/15 text-profit'
                            : 'border-hairline bg-elevated text-text-muted hover:text-text-primary'
                        }`}
                      >
                        {em}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-hairline bg-elevated/40 px-3 py-2">
                <span className="text-[11px] text-text-muted">Confidence Level</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setConfidence(lvl)}
                      className={`tabular-nums-mono h-7 w-7 rounded-md border text-xs font-bold transition ${
                        confidence >= lvl
                          ? 'border-cyan-accent bg-cyan-accent/20 text-cyan-accent'
                          : 'border-hairline bg-obsidian text-text-muted'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Inline Strategy Rules Checklist */}
            {activeRules.length > 0 && (
              <div className="rounded-xl border border-hairline bg-elevated/30 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-text-primary">
                    Strategy Rules Compliance
                  </span>
                  <span className="tabular-nums-mono text-[10px] text-text-muted">
                    {Object.values(ruleMap).filter((v) => v === 'FOLLOWED').length}/
                    {activeRules.length} followed
                  </span>
                </div>
                <div className="space-y-1.5">
                  {activeRules.map((rule) => {
                    const current = ruleMap[rule.id] ?? 'SKIPPED';
                    return (
                      <div
                        key={rule.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-obsidian/70 px-2.5 py-2"
                      >
                        <span className="min-w-0 flex-1 text-xs text-text-primary">
                          {rule.title}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          {(
                            [
                              { id: 'FOLLOWED', icon: Check, cls: 'border-profit bg-profit/20 text-profit' },
                              { id: 'BROKEN', icon: Ban, cls: 'border-loss bg-loss/20 text-loss' },
                              { id: 'SKIPPED', icon: Minus, cls: 'border-text-muted bg-elevated text-text-primary' },
                            ] as const
                          ).map(({ id, icon: Icon, cls }) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() =>
                                setRuleMap((prev) => ({ ...prev, [rule.id]: id }))
                              }
                              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                                current === id
                                  ? cls
                                  : 'border-hairline bg-transparent text-text-muted hover:text-text-primary'
                              }`}
                              title={id}
                            >
                              <Icon className="h-2.5 w-2.5" />
                              <span className="hidden sm:inline">
                                {id === 'FOLLOWED' ? 'Follow' : id === 'BROKEN' ? 'Broke' : 'Skip'}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Notes */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Entry Thesis</label>
                <textarea
                  rows={2}
                  value={notesEntry}
                  onChange={(e) => setNotesEntry(e.target.value)}
                  placeholder="Why did you take this setup?"
                  className="w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-text-muted">Post-Trade Review</label>
                <textarea
                  rows={2}
                  value={notesReview}
                  onChange={(e) => setNotesReview(e.target.value)}
                  placeholder="What went well or leaked?"
                  className="w-full rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary focus:border-cyan-accent focus:outline-none"
                />
              </div>
            </div>

            {/* Screenshot drop zone / URL */}
            <div className="space-y-2">
              <label className="block text-[11px] text-text-muted">
                Chart Screenshot (Upload or URL)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={onDropFile}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-hairline bg-obsidian px-3 py-2.5 text-xs text-text-muted transition hover:border-cyan-accent/50 hover:text-text-primary"
                >
                  <Upload className="h-3.5 w-3.5 text-cyan-accent" />
                  <span>{uploading ? 'Uploading…' : 'Drop image or click to attach'}</span>
                  <input type="file" accept="image/*" onChange={onFileChange} className="hidden" />
                </label>
                <input
                  type="url"
                  placeholder="Or paste image URL..."
                  value={screenshotUrl.startsWith('data:') ? '' : screenshotUrl}
                  onChange={(e) => setScreenshotUrl(e.target.value)}
                  className="flex-1 rounded-lg border border-hairline bg-obsidian px-2.5 py-2 text-xs text-text-primary placeholder:text-text-muted/60 focus:border-cyan-accent focus:outline-none"
                />
              </div>
              {screenshotUrl && (
                <div className="relative overflow-hidden rounded-lg border border-hairline bg-obsidian p-1.5">
                  <img
                    src={screenshotUrl}
                    alt="Trade chart preview"
                    className="max-h-36 w-full rounded object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setScreenshotUrl('')}
                    className="absolute top-3 right-3 rounded-md bg-obsidian/80 p-1 text-text-muted hover:text-loss"
                    aria-label="Remove screenshot"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  <div className="mt-1 flex items-center gap-1 px-1 text-[10px] text-text-muted">
                    <ImageIcon className="h-3 w-3" /> Screenshot attached
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-hairline bg-panel px-4 py-3 sm:px-5">
            <button
              type="button"
              onClick={closeTradeDrawer}
              className="rounded-lg border border-hairline bg-elevated px-4 py-2 text-xs font-medium text-text-primary transition hover:border-text-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-cyan-accent px-5 py-2 text-xs font-semibold text-obsidian transition hover:brightness-110 disabled:opacity-50"
            >
              {submitting ? 'Saving…' : editingTrade ? 'Update Trade' : 'Save Trade'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
