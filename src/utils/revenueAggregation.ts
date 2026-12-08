export type PaymentGatewayId = 'stripe' | 'paypal' | 'crypto';

export interface WifiTransactionRecord {
  id?: string;
  amount?: number | string;
  createdAt?: unknown;
  status?: string;
  gateway?: string;
  paymentMethod?: string;
  paymentReference?: string | null;
  sessionId?: string;
  cryptoToken?: string | null;
  cryptoAmount?: number | null;
  currency?: string;
  planName?: string;
  passName?: string;
  durationMinutes?: number;
  duration?: string | number;
  locationId?: string;
  locationName?: string;
  voucherCode?: string;
  [key: string]: unknown;
}

export interface RevenueTimePoint {
  key: string;
  name: string;
  fullLabel: string;
  stripe: number;
  paypal: number;
  crypto: number;
  total: number;
  stripeCount: number;
  paypalCount: number;
  cryptoCount: number;
  totalCount: number;
}

export interface GatewayTotals {
  stripe: number;
  paypal: number;
  crypto: number;
  total: number;
  stripeCount: number;
  paypalCount: number;
  cryptoCount: number;
  totalCount: number;
}

const MONTHS_SHORT_FR = [
  'Jan',
  'Fév',
  'Mar',
  'Avr',
  'Mai',
  'Juin',
  'Juil',
  'Aoû',
  'Sep',
  'Oct',
  'Nov',
  'Déc',
];

const DAYS_SHORT_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

/**
 * Safely parse Firestore Timestamp, ISO string, or epoch milliseconds into a Date.
 */
export function parseTransactionDate(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw === 'object' && raw !== null) {
    const maybeTs = raw as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (typeof maybeTs.seconds === 'number') {
      const d = new Date(maybeTs.seconds * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  if (typeof raw === 'number' || typeof raw === 'string') {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Determine whether a transaction represents settled/completed revenue.
 */
export function isSettledTransaction(tx: WifiTransactionRecord): boolean {
  if (!tx.status) return true;
  const normalized = String(tx.status).toLowerCase().trim();
  return (
    normalized === 'paid' ||
    normalized === 'succeeded' ||
    normalized === 'completed' ||
    normalized === 'captured'
  );
}

/**
 * Deterministically classify a Wi-Fi transaction into Stripe, PayPal, or Crypto.
 */
export function classifyPaymentGateway(tx: WifiTransactionRecord): PaymentGatewayId {
  const gateway = String(tx.gateway || '').toLowerCase().trim();
  const method = String(tx.paymentMethod || '').toLowerCase().trim();
  const ref = String(tx.paymentReference || tx.sessionId || '').toLowerCase().trim();
  const cryptoToken = String(tx.cryptoToken || '').trim();

  if (
    gateway === 'solana' ||
    gateway === 'crypto' ||
    cryptoToken.length > 0 ||
    (tx.cryptoAmount !== null && tx.cryptoAmount !== undefined && Number(tx.cryptoAmount) > 0) ||
    method.includes('crypto') ||
    method.includes('solana') ||
    method.includes('usdc') ||
    method.includes('phantom') ||
    ref.startsWith('sol_')
  ) {
    return 'crypto';
  }

  if (
    gateway === 'paypal' ||
    method.includes('paypal') ||
    ref.startsWith('pay-') ||
    ref.startsWith('pp-') ||
    ref.startsWith('paypal')
  ) {
    return 'paypal';
  }

  return 'stripe';
}

export function getTransactionGatewayLabel(tx: WifiTransactionRecord): string {
  const gw = classifyPaymentGateway(tx);
  if (gw === 'paypal') return tx.paymentMethod || 'PayPal';
  if (gw === 'crypto') {
    if (tx.cryptoToken) return `Crypto (${tx.cryptoToken})`;
    return tx.paymentMethod || 'Crypto (Solana)';
  }
  return tx.paymentMethod || 'Stripe (Carte)';
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface DateRangeFilter {
  startDate?: Date | null;
  endDate?: Date | null;
}

function toLocalStartOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function toLocalEndOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

export function normalizeDateRange(range?: DateRangeFilter): {
  start: Date | null;
  end: Date | null;
} {
  if (!range) return { start: null, end: null };
  let start = range.startDate ? toLocalStartOfDay(range.startDate) : null;
  let end = range.endDate ? toLocalEndOfDay(range.endDate) : null;
  if (start && Number.isNaN(start.getTime())) start = null;
  if (end && Number.isNaN(end.getTime())) end = null;
  if (start && end && start.getTime() > end.getTime()) {
    const swappedStart = toLocalStartOfDay(end);
    const swappedEnd = toLocalEndOfDay(start);
    return { start: swappedStart, end: swappedEnd };
  }
  return { start, end };
}

/**
 * Filter Wi-Fi transactions inclusively by local startDate/endDate bounds.
 */
export function filterTransactionsByDateRange<T extends WifiTransactionRecord>(
  transactions: T[],
  range?: DateRangeFilter
): T[] {
  const { start, end } = normalizeDateRange(range);
  if (!start && !end) return transactions;

  const startMs = start ? start.getTime() : -Infinity;
  const endMs = end ? end.getTime() : Infinity;

  return transactions.filter((tx) => {
    const dt = parseTransactionDate(tx.createdAt);
    if (!dt) return false;
    const ms = dt.getTime();
    return ms >= startMs && ms <= endMs;
  });
}

export interface AggregatedGatewayRevenue {
  dailyData: RevenueTimePoint[];
  monthlyData: RevenueTimePoint[];
  dailyTotals: GatewayTotals;
  monthlyTotals: GatewayTotals;
  allTimeTotals: GatewayTotals;
}

/**
 * Aggregate completed Wi-Fi transactions into Daily (rolling N days) and Monthly (rolling N months)
 * series split cleanly by Stripe, PayPal, and Crypto.
 */
export function aggregateRevenueByGateway(
  transactions: WifiTransactionRecord[],
  options?: {
    referenceDate?: Date;
    dailyWindowDays?: number;
    monthlyWindowMonths?: number;
    startDate?: Date | null;
    endDate?: Date | null;
  }
): AggregatedGatewayRevenue {
  const now = options?.referenceDate ? new Date(options.referenceDate) : new Date();
  const dailyWindowDays = options?.dailyWindowDays ?? 14;
  const monthlyWindowMonths = options?.monthlyWindowMonths ?? 6;
  const { start: customStart, end: customEnd } = normalizeDateRange({
    startDate: options?.startDate,
    endDate: options?.endDate,
  });

  // Determine Daily Window [dailyStart .. dailyEnd]
  const dailyEndRef = customEnd ? toLocalStartOfDay(customEnd) : toLocalStartOfDay(now);
  let dailyStartRef = customStart
    ? toLocalStartOfDay(customStart)
    : new Date(
        dailyEndRef.getFullYear(),
        dailyEndRef.getMonth(),
        dailyEndRef.getDate() - (dailyWindowDays - 1)
      );

  const maxSpanMs = 365 * 24 * 60 * 60 * 1000;
  if (dailyEndRef.getTime() - dailyStartRef.getTime() > maxSpanMs) {
    dailyStartRef = new Date(
      dailyEndRef.getFullYear(),
      dailyEndRef.getMonth(),
      dailyEndRef.getDate() - 365
    );
  }

  const todayStart = toLocalStartOfDay(now);
  const dailyMap = new Map<string, RevenueTimePoint>();
  for (
    let cursor = new Date(dailyStartRef.getFullYear(), dailyStartRef.getMonth(), dailyStartRef.getDate());
    cursor.getTime() <= dailyEndRef.getTime();
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1)
  ) {
    const key = formatDayKey(cursor);
    const dayNum = cursor.getDate();
    const monthShort = MONTHS_SHORT_FR[cursor.getMonth()];
    const dayShort = DAYS_SHORT_FR[cursor.getDay()];
    const isToday = cursor.getTime() === todayStart.getTime();
    const name = isToday ? "Auj." : `${dayNum} ${monthShort}`;
    const fullLabel = isToday
      ? `Aujourd'hui (${dayNum} ${monthShort})`
      : `${dayShort} ${dayNum} ${monthShort} ${cursor.getFullYear()}`;
    dailyMap.set(key, {
      key,
      name,
      fullLabel,
      stripe: 0,
      paypal: 0,
      crypto: 0,
      total: 0,
      stripeCount: 0,
      paypalCount: 0,
      cryptoCount: 0,
      totalCount: 0,
    });
  }

  // Determine Monthly Window [monthlyStart .. monthlyEnd]
  const monthlyEndAnchor = customEnd
    ? new Date(customEnd.getFullYear(), customEnd.getMonth(), 1)
    : new Date(now.getFullYear(), now.getMonth(), 1);
  let monthlyStartAnchor = customStart
    ? new Date(customStart.getFullYear(), customStart.getMonth(), 1)
    : new Date(
        monthlyEndAnchor.getFullYear(),
        monthlyEndAnchor.getMonth() - (monthlyWindowMonths - 1),
        1
      );

  const monthDiff =
    (monthlyEndAnchor.getFullYear() - monthlyStartAnchor.getFullYear()) * 12 +
    (monthlyEndAnchor.getMonth() - monthlyStartAnchor.getMonth());
  if (monthDiff > 59) {
    monthlyStartAnchor = new Date(
      monthlyEndAnchor.getFullYear(),
      monthlyEndAnchor.getMonth() - 59,
      1
    );
  }

  const monthlyMap = new Map<string, RevenueTimePoint>();
  for (
    let cursor = new Date(monthlyStartAnchor.getFullYear(), monthlyStartAnchor.getMonth(), 1);
    cursor.getTime() <= monthlyEndAnchor.getTime();
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
  ) {
    const key = formatMonthKey(cursor);
    const monthShort = MONTHS_SHORT_FR[cursor.getMonth()];
    const yearShort = String(cursor.getFullYear()).slice(-2);
    monthlyMap.set(key, {
      key,
      name: `${monthShort} ${yearShort}`,
      fullLabel: `${monthShort} ${cursor.getFullYear()}`,
      stripe: 0,
      paypal: 0,
      crypto: 0,
      total: 0,
      stripeCount: 0,
      paypalCount: 0,
      cryptoCount: 0,
      totalCount: 0,
    });
  }

  const allTimeTotals: GatewayTotals = {
    stripe: 0,
    paypal: 0,
    crypto: 0,
    total: 0,
    stripeCount: 0,
    paypalCount: 0,
    cryptoCount: 0,
    totalCount: 0,
  };

  const rangeStartMs = customStart ? customStart.getTime() : -Infinity;
  const rangeEndMs = customEnd ? customEnd.getTime() : Infinity;

  for (const tx of transactions) {
    if (!isSettledTransaction(tx)) continue;
    const amount = Number(tx.amount);
    if (!Number.isFinite(amount) || amount < 0) continue;

    const dt = parseTransactionDate(tx.createdAt);
    if (customStart || customEnd) {
      if (!dt) continue;
      const ms = dt.getTime();
      if (ms < rangeStartMs || ms > rangeEndMs) continue;
    }

    const gateway = classifyPaymentGateway(tx);
    allTimeTotals[gateway] += amount;
    allTimeTotals.total += amount;
    allTimeTotals.totalCount += 1;
    if (gateway === 'stripe') allTimeTotals.stripeCount += 1;
    else if (gateway === 'paypal') allTimeTotals.paypalCount += 1;
    else allTimeTotals.cryptoCount += 1;

    if (!dt) continue;

    const dKey = formatDayKey(dt);
    const dayPoint = dailyMap.get(dKey);
    if (dayPoint) {
      dayPoint[gateway] += amount;
      dayPoint.total += amount;
      dayPoint.totalCount += 1;
      if (gateway === 'stripe') dayPoint.stripeCount += 1;
      else if (gateway === 'paypal') dayPoint.paypalCount += 1;
      else dayPoint.cryptoCount += 1;
    }

    const mKey = formatMonthKey(dt);
    const monthPoint = monthlyMap.get(mKey);
    if (monthPoint) {
      monthPoint[gateway] += amount;
      monthPoint.total += amount;
      monthPoint.totalCount += 1;
      if (gateway === 'stripe') monthPoint.stripeCount += 1;
      else if (gateway === 'paypal') monthPoint.paypalCount += 1;
      else monthPoint.cryptoCount += 1;
    }
  }

  const finalizeSeries = (points: Iterable<RevenueTimePoint>): RevenueTimePoint[] =>
    Array.from(points).map((p) => ({
      ...p,
      stripe: roundCurrency(p.stripe),
      paypal: roundCurrency(p.paypal),
      crypto: roundCurrency(p.crypto),
      total: roundCurrency(p.total),
    }));

  const sumSeries = (points: RevenueTimePoint[]): GatewayTotals =>
    points.reduce<GatewayTotals>(
      (acc, p) => ({
        stripe: roundCurrency(acc.stripe + p.stripe),
        paypal: roundCurrency(acc.paypal + p.paypal),
        crypto: roundCurrency(acc.crypto + p.crypto),
        total: roundCurrency(acc.total + p.total),
        stripeCount: acc.stripeCount + p.stripeCount,
        paypalCount: acc.paypalCount + p.paypalCount,
        cryptoCount: acc.cryptoCount + p.cryptoCount,
        totalCount: acc.totalCount + p.totalCount,
      }),
      {
        stripe: 0,
        paypal: 0,
        crypto: 0,
        total: 0,
        stripeCount: 0,
        paypalCount: 0,
        cryptoCount: 0,
        totalCount: 0,
      }
    );

  const dailyData = finalizeSeries(dailyMap.values());
  const monthlyData = finalizeSeries(monthlyMap.values());

  return {
    dailyData,
    monthlyData,
    dailyTotals: sumSeries(dailyData),
    monthlyTotals: sumSeries(monthlyData),
    allTimeTotals: {
      ...allTimeTotals,
      stripe: roundCurrency(allTimeTotals.stripe),
      paypal: roundCurrency(allTimeTotals.paypal),
      crypto: roundCurrency(allTimeTotals.crypto),
      total: roundCurrency(allTimeTotals.total),
    },
  };
}
