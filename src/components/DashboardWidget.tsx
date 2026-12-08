import React, { useState, useMemo } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  DollarSign,
  ArrowUpRight,
  MoreHorizontal,
  CreditCard,
  Wallet,
  Coins,
} from 'lucide-react';
import {
  WifiTransactionRecord,
  PaymentGatewayId,
  RevenueTimePoint,
  aggregateRevenueByGateway,
} from '../utils/revenueAggregation';

export type WifiTransaction = WifiTransactionRecord;

export interface DashboardWidgetProps {
  transactions?: WifiTransactionRecord[];
  startDate?: Date | null;
  endDate?: Date | null;
  title?: string;
  subtitle?: string;
  className?: string;
  currencySymbol?: string;
  showControls?: boolean;
  defaultTimeframe?: 'daily' | 'monthly';
  defaultChartType?: 'bar' | 'area';
  onViewAll?: () => void;
  isDraggable?: boolean;
}

const GATEWAY_META: Record<
  PaymentGatewayId,
  { label: string; shortLabel: string; color: string; strokeClass: string }
> = {
  stripe: {
    label: 'Stripe (Cartes)',
    shortLabel: 'Stripe',
    color: '#6366f1',
    strokeClass: 'text-indigo-600 dark:text-indigo-400',
  },
  paypal: {
    label: 'PayPal',
    shortLabel: 'PayPal',
    color: '#0ea5e9',
    strokeClass: 'text-sky-600 dark:text-sky-400',
  },
  crypto: {
    label: 'Crypto (Solana)',
    shortLabel: 'Crypto',
    color: '#10b981',
    strokeClass: 'text-emerald-600 dark:text-emerald-400',
  },
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    name?: string;
    value?: number;
    color?: string;
    payload?: RevenueTimePoint;
  }>;
  currencySymbol: string;
}

function RevenueGatewayTooltip({ active, payload, currencySymbol }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const rows: { id: PaymentGatewayId; label: string; color: string; amount: number; count: number }[] = [
    {
      id: 'stripe',
      label: GATEWAY_META.stripe.shortLabel,
      color: GATEWAY_META.stripe.color,
      amount: point.stripe,
      count: point.stripeCount,
    },
    {
      id: 'paypal',
      label: GATEWAY_META.paypal.shortLabel,
      color: GATEWAY_META.paypal.color,
      amount: point.paypal,
      count: point.paypalCount,
    },
    {
      id: 'crypto',
      label: GATEWAY_META.crypto.shortLabel,
      color: GATEWAY_META.crypto.color,
      amount: point.crypto,
      count: point.cryptoCount,
    },
  ];

  const activeKeys = new Set(payload.map((p) => p.dataKey));
  const filteredRows = rows.filter((r) => activeKeys.has(r.id));
  const visibleTotal = filteredRows.reduce((sum, r) => sum + r.amount, 0);
  const visibleCount = filteredRows.reduce((sum, r) => sum + r.count, 0);

  return (
    <div className="bg-slate-950/95 text-white border border-white/15 rounded-2xl px-4 py-3 shadow-xl text-xs min-w-[210px] backdrop-blur-md">
      <div className="font-semibold text-slate-200 pb-2 mb-2 border-b border-white/10 flex items-center justify-between gap-3">
        <span>{point.fullLabel}</span>
        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
          {visibleCount} tx
        </span>
      </div>
      <div className="space-y-1.5">
        {filteredRows.map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-slate-300">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: row.color }}
              />
              <span>{row.label}</span>
              <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                ({row.count})
              </span>
            </div>
            <span className="font-mono font-semibold text-white tabular-nums">
              {currencySymbol}
              {row.amount.toFixed(2)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between font-semibold">
        <span className="text-slate-300">Total période</span>
        <span className="font-mono text-emerald-400 tabular-nums">
          {currencySymbol}
          {visibleTotal.toFixed(2)}
        </span>
      </div>
    </div>
  );
}

export function DashboardWidget({
  transactions = [],
  startDate = null,
  endDate = null,
  title = 'Revenus Wi-Fi par Passerelle',
  subtitle = 'Ventilation quotidienne et mensuelle Stripe, PayPal & Crypto',
  className = '',
  currencySymbol = '€',
  showControls = true,
  defaultTimeframe = 'daily',
  defaultChartType = 'bar',
  onViewAll,
  isDraggable = false,
}: DashboardWidgetProps) {
  const [timeframe, setTimeframe] = useState<'daily' | 'monthly'>(defaultTimeframe);
  const [chartType, setChartType] = useState<'bar' | 'area'>(defaultChartType);
  const [gatewayFilter, setGatewayFilter] = useState<'all' | PaymentGatewayId>('all');

  const hasCustomDateRange = Boolean(startDate || endDate);

  const aggregated = useMemo(
    () =>
      aggregateRevenueByGateway(transactions, {
        dailyWindowDays: 14,
        monthlyWindowMonths: 6,
        startDate,
        endDate,
      }),
    [transactions, startDate, endDate]
  );

  const currentChartData =
    timeframe === 'daily' ? aggregated.dailyData : aggregated.monthlyData;
  const periodTotals =
    timeframe === 'daily' ? aggregated.dailyTotals : aggregated.monthlyTotals;

  const customRangeSummary = useMemo(() => {
    if (!hasCustomDateRange) return null;
    const fmt = (d: Date) =>
      d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
    if (startDate && endDate) {
      if (startDate.toDateString() === endDate.toDateString()) return fmt(startDate);
      return `${fmt(startDate)} – ${fmt(endDate)}`;
    }
    if (startDate) return `Depuis ${fmt(startDate)}`;
    if (endDate) return `Jusqu'au ${fmt(endDate)}`;
    return null;
  }, [hasCustomDateRange, startDate, endDate]);

  const xAxisInterval = useMemo(() => {
    const len = currentChartData.length;
    if (len <= 8) return 0;
    if (len <= 16) return timeframe === 'daily' ? 1 : 0;
    return Math.max(1, Math.ceil(len / 8) - 1);
  }, [currentChartData.length, timeframe]);

  const showStripe = gatewayFilter === 'all' || gatewayFilter === 'stripe';
  const showPayPal = gatewayFilter === 'all' || gatewayFilter === 'paypal';
  const showCrypto = gatewayFilter === 'all' || gatewayFilter === 'crypto';

  const displayedTotal =
    gatewayFilter === 'all'
      ? periodTotals.total
      : periodTotals[gatewayFilter];

  const displayedCount =
    gatewayFilter === 'all'
      ? periodTotals.totalCount
      : gatewayFilter === 'stripe'
      ? periodTotals.stripeCount
      : gatewayFilter === 'paypal'
      ? periodTotals.paypalCount
      : periodTotals.cryptoCount;

  const sharePercent = (amount: number): string => {
    if (periodTotals.total <= 0) return '0%';
    return `${Math.round((amount / periodTotals.total) * 100)}%`;
  };

  const hasTransactionsInPeriod = periodTotals.totalCount > 0;

  return (
    <div
      className={`bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-3xl p-6 backdrop-blur-md shadow-sm transition-all ${className}`}
    >
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6">
        <div className="flex items-start sm:items-center gap-3">
          {isDraggable && (
            <div
              className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 pt-1 sm:pt-0"
              aria-label="Déplacer le widget"
            >
              <MoreHorizontal size={20} />
            </div>
          )}
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/20">
            <DollarSign size={20} />
          </div>
          <div>
            <h3 className="font-semibold text-lg text-slate-900 dark:text-white">
              {title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
              <span>{subtitle}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-xs tabular-nums">
                {customRangeSummary
                  ? customRangeSummary
                  : timeframe === 'daily'
                  ? '14 derniers jours'
                  : '6 derniers mois'}
              </span>
            </p>
          </div>
        </div>

        {/* Interactive Controls */}
        {showControls && (
          <div
            className="flex flex-wrap items-center gap-2"
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {/* Gateway Filter */}
            <div
              className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-xl border border-slate-200/60 dark:border-white/5"
              role="group"
              aria-label="Filtrer par passerelle de paiement"
            >
              {(
                [
                  { id: 'all', label: 'Toutes' },
                  { id: 'stripe', label: 'Stripe' },
                  { id: 'paypal', label: 'PayPal' },
                  { id: 'crypto', label: 'Crypto' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setGatewayFilter(item.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                    gatewayFilter === item.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Chart Type Toggle */}
            <div
              className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-xl border border-slate-200/60 dark:border-white/5"
              role="group"
              aria-label="Type de graphique"
            >
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                  chartType === 'bar'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Barres
              </button>
              <button
                type="button"
                onClick={() => setChartType('area')}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                  chartType === 'area'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Courbes
              </button>
            </div>

            {/* Timeframe Toggle: Daily vs Monthly */}
            <div
              className="flex bg-slate-100 dark:bg-white/5 p-1 rounded-xl border border-slate-200/60 dark:border-white/5"
              role="group"
              aria-label="Période d'analyse"
            >
              <button
                type="button"
                onClick={() => setTimeframe('daily')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  timeframe === 'daily'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Quotidien
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('monthly')}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${
                  timeframe === 'monthly'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Mensuel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Gateway KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6 pb-5 border-b border-slate-200/80 dark:border-white/10">
        <div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
            Revenu {hasCustomDateRange ? '(période)' : timeframe === 'daily' ? '(14j)' : '(6m)'}
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5 block">
            {currencySymbol}
            {displayedTotal.toFixed(2)}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {displayedCount} transaction{displayedCount > 1 ? 's' : ''}
          </span>
        </div>

        <div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <CreditCard size={13} className="text-indigo-500 shrink-0" />
            <span>Stripe</span>
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5 block">
            {currencySymbol}
            {periodTotals.stripe.toFixed(2)}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {sharePercent(periodTotals.stripe)} · {periodTotals.stripeCount} tx
          </span>
        </div>

        <div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Wallet size={13} className="text-sky-500 shrink-0" />
            <span>PayPal</span>
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 mt-0.5 block">
            {currencySymbol}
            {periodTotals.paypal.toFixed(2)}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {sharePercent(periodTotals.paypal)} · {periodTotals.paypalCount} tx
          </span>
        </div>

        <div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Coins size={13} className="text-emerald-500 shrink-0" />
            <span>Crypto (Solana)</span>
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5 block">
            {currencySymbol}
            {periodTotals.crypto.toFixed(2)}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {sharePercent(periodTotals.crypto)} · {periodTotals.cryptoCount} tx
          </span>
        </div>
      </div>

      {/* Recharts Visualization */}
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'bar' ? (
            <BarChart
              data={currentChartData}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(148, 163, 184, 0.16)"
              />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                interval={xAxisInterval}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                dy={8}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(val) => `${currencySymbol}${val}`}
                dx={-4}
              />
              <Tooltip
                cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }}
                content={<RevenueGatewayTooltip currencySymbol={currencySymbol} />}
              />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="square"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '12px' }}
              />
              {showStripe && (
                <Bar
                  name={GATEWAY_META.stripe.label}
                  dataKey="stripe"
                  stackId="revenue"
                  fill={GATEWAY_META.stripe.color}
                  radius={
                    !showPayPal && !showCrypto ? [6, 6, 0, 0] : [0, 0, 0, 0]
                  }
                />
              )}
              {showPayPal && (
                <Bar
                  name={GATEWAY_META.paypal.shortLabel}
                  dataKey="paypal"
                  stackId="revenue"
                  fill={GATEWAY_META.paypal.color}
                  radius={!showCrypto ? [6, 6, 0, 0] : [0, 0, 0, 0]}
                />
              )}
              {showCrypto && (
                <Bar
                  name={GATEWAY_META.crypto.label}
                  dataKey="crypto"
                  stackId="revenue"
                  fill={GATEWAY_META.crypto.color}
                  radius={[6, 6, 0, 0]}
                />
              )}
            </BarChart>
          ) : (
            <AreaChart
              data={currentChartData}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id="stripeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="paypalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="cryptoGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(148, 163, 184, 0.16)"
              />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                interval={xAxisInterval}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                dy={8}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                tickFormatter={(val) => `${currencySymbol}${val}`}
                dx={-4}
              />
              <Tooltip
                content={<RevenueGatewayTooltip currencySymbol={currencySymbol} />}
              />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '12px' }}
              />
              {showStripe && (
                <Area
                  type="monotone"
                  name={GATEWAY_META.stripe.label}
                  dataKey="stripe"
                  stroke={GATEWAY_META.stripe.color}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#stripeGrad)"
                />
              )}
              {showPayPal && (
                <Area
                  type="monotone"
                  name={GATEWAY_META.paypal.shortLabel}
                  dataKey="paypal"
                  stroke={GATEWAY_META.paypal.color}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#paypalGrad)"
                />
              )}
              {showCrypto && (
                <Area
                  type="monotone"
                  name={GATEWAY_META.crypto.label}
                  dataKey="crypto"
                  stroke={GATEWAY_META.crypto.color}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#cryptoGrad)"
                />
              )}
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Footer Info & Navigation */}
      <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-white/5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <div>
          {hasTransactionsInPeriod ? (
            <span>
              Données temps réel Firestore ·{' '}
              {hasCustomDateRange ? 'Total période sélectionnée' : 'Total cumulé'} (
              {aggregated.allTimeTotals.totalCount} tx) :{' '}
              <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {currencySymbol}
                {aggregated.allTimeTotals.total.toFixed(2)}
              </strong>
            </span>
          ) : (
            <span>
              Aucune transaction réglée sur cette fenêtre — les paiements Stripe, PayPal et Crypto apparaîtront en temps réel.
            </span>
          )}
        </div>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
          >
            Voir les transactions détaillées
            <ArrowUpRight size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

export default DashboardWidget;
