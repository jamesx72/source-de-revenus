import {
  aggregateRevenueByGateway,
  classifyPaymentGateway,
  filterTransactionsByDateRange,
  getTransactionGatewayLabel,
  isSettledTransaction,
} from './src/utils/revenueAggregation';

function assert(condition: boolean, label: string) {
  if (!condition) {
    console.error(`❌ [FAIL] ${label}`);
    process.exit(1);
  }
  console.log(`✅ [PASS] ${label}`);
}

const refDate = new Date('2026-12-08T12:00:00Z');

// 1. Gateway classification checks
assert(classifyPaymentGateway({ sessionId: 'cs_test_123', amount: 5 }) === 'stripe', 'Legacy Stripe checkout session classifies as stripe');
assert(classifyPaymentGateway({ gateway: 'paypal', paymentMethod: 'PayPal Express', amount: 5 }) === 'paypal', 'PayPal gateway classifies as paypal');
assert(classifyPaymentGateway({ gateway: 'solana', cryptoToken: 'SOL', cryptoAmount: 0.03, amount: 5 }) === 'crypto', 'Solana SOL classifies as crypto');
assert(classifyPaymentGateway({ paymentMethod: 'USDC-SPL', amount: 15 }) === 'crypto', 'USDC-SPL paymentMethod classifies as crypto');
assert(getTransactionGatewayLabel({ gateway: 'solana', cryptoToken: 'USDC' }) === 'Crypto (USDC)', 'Formats Crypto token label cleanly');

// 2. Settled status filtering
assert(isSettledTransaction({ status: 'paid' }) === true, 'paid status is settled');
assert(isSettledTransaction({ status: 'succeeded' }) === true, 'succeeded status is settled');
assert(isSettledTransaction({ status: 'pending' }) === false, 'pending status is excluded');
assert(isSettledTransaction({ status: 'failed' }) === false, 'failed status is excluded');

// 3. Daily & Monthly aggregation accuracy
const sampleTx = [
  { id: 'tx1', sessionId: 'cs_1', status: 'paid', amount: 5.5, createdAt: '2026-12-08T09:00:00Z' },
  { id: 'tx2', gateway: 'paypal', status: 'paid', amount: 2.0, createdAt: '2026-12-08T10:00:00Z' },
  { id: 'tx3', gateway: 'solana', cryptoToken: 'SOL', status: 'paid', amount: 15.0, createdAt: '2026-12-08T11:00:00Z' },
  { id: 'tx4', gateway: 'stripe', status: 'succeeded', amount: 10.0, createdAt: '2026-12-02T14:00:00Z' },
  {
    id: 'tx5',
    gateway: 'paypal',
    status: 'paid',
    amount: 7.5,
    createdAt: { toDate: () => new Date('2026-11-15T10:00:00Z') },
  },
  { id: 'tx6', gateway: 'solana', status: 'pending', amount: 99.0, createdAt: '2026-12-08T11:30:00Z' }, // must be excluded
];

const res = aggregateRevenueByGateway(sampleTx, { referenceDate: refDate });
assert(res.dailyData.length === 14, 'Daily series contains 14 rolling days');
assert(res.monthlyData.length === 6, 'Monthly series contains 6 rolling months');

const todayPoint = res.dailyData[res.dailyData.length - 1];
assert(todayPoint.stripe === 5.5 && todayPoint.paypal === 2.0 && todayPoint.crypto === 15.0, 'Today point matches Stripe, PayPal, and Crypto exact amounts');
assert(todayPoint.total === 22.5 && todayPoint.totalCount === 3, 'Today total excludes pending transaction');

assert(res.dailyTotals.stripe === 15.5, '14-day Stripe total sums Dec 2 + Dec 8');
assert(res.dailyTotals.paypal === 2.0, '14-day PayPal total excludes Nov transaction');
assert(res.dailyTotals.crypto === 15.0, '14-day Crypto total matches');

assert(res.monthlyTotals.paypal === 9.5, '6-month PayPal total includes Nov + Dec');
assert(res.monthlyTotals.total === 40.0 && res.monthlyTotals.totalCount === 5, '6-month grand total equals 40.00 across 5 settled tx');

// 4. Empty state produces strict zeros (zero mock data)
const emptyRes = aggregateRevenueByGateway([], { referenceDate: refDate });
assert(emptyRes.dailyTotals.total === 0 && emptyRes.monthlyTotals.total === 0, 'Empty transactions produce strict zero revenue without mock fallback');

// 5. Custom Date Range filtering & chart windowing
const customStart = new Date(2026, 11, 1); // Dec 1, 2026 local
const customEnd = new Date(2026, 11, 3); // Dec 3, 2026 local
const filteredDec1to3 = filterTransactionsByDateRange(sampleTx, {
  startDate: customStart,
  endDate: customEnd,
});
assert(filteredDec1to3.length === 1 && filteredDec1to3[0].id === 'tx4', 'Custom date range filters transactions strictly to Dec 1–3');

const swappedFiltered = filterTransactionsByDateRange(sampleTx, {
  startDate: customEnd,
  endDate: customStart,
});
assert(swappedFiltered.length === 1 && swappedFiltered[0].id === 'tx4', 'Reversed date bounds auto-swap cleanly');

const customAgg = aggregateRevenueByGateway(sampleTx, {
  referenceDate: refDate,
  startDate: customStart,
  endDate: customEnd,
});
assert(customAgg.dailyData.length === 3, 'Custom 3-day window generates exactly 3 daily buckets');
assert(customAgg.monthlyData.length === 1, 'Custom same-month range generates 1 monthly bucket');
assert(customAgg.dailyTotals.stripe === 10.0 && customAgg.dailyTotals.total === 10.0, 'Custom date range totals exclude transactions outside Dec 1–3');

console.log('\nALL REVENUE AGGREGATION TESTS PASSED');
