import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  Download,
  FileText,
  Receipt,
  Search,
  Wallet,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import {
  PaymentGatewayId,
  WifiTransactionRecord,
  classifyPaymentGateway,
  isSettledTransaction,
  parseTransactionDate,
} from '../utils/revenueAggregation';

export interface TransactionsLocation {
  id: string;
  name?: string;
  address?: string;
  wifiSsid?: string;
}

export interface TransactionsTableProps {
  transactions?: WifiTransactionRecord[];
  locations?: TransactionsLocation[];
  title?: string;
  description?: string;
  currencySymbol?: string;
  pageSize?: number;
  className?: string;
  onViewReceipt?: (tx: WifiTransactionRecord) => void;
  onDownloadReceipt?: (tx: WifiTransactionRecord) => void;
  onViewAll?: () => void;
}

type PlatformFilter = 'all' | PaymentGatewayId;
type StatusFilter = 'all' | 'settled' | 'pending' | 'failed';
type SortField = 'date' | 'amount';
type SortDirection = 'asc' | 'desc';

function normalizeStatusCategory(tx: WifiTransactionRecord): 'settled' | 'pending' | 'failed' {
  if (isSettledTransaction(tx)) return 'settled';
  const s = String(tx.status || '').toLowerCase().trim();
  if (s === 'pending' || s === 'processing' || s === 'open' || s === 'requires_payment_method') {
    return 'pending';
  }
  return 'failed';
}

function getPlatformMeta(tx: WifiTransactionRecord): {
  id: PaymentGatewayId;
  name: string;
  detail: string;
  badgeVariant: 'indigo' | 'info' | 'success';
  Icon: typeof CreditCard;
} {
  const id = classifyPaymentGateway(tx);
  if (id === 'paypal') {
    return {
      id,
      name: 'PayPal',
      detail: tx.paymentMethod && tx.paymentMethod !== 'PayPal' ? String(tx.paymentMethod) : 'PayPal Express',
      badgeVariant: 'info',
      Icon: Wallet,
    };
  }
  if (id === 'crypto') {
    const token = tx.cryptoToken ? String(tx.cryptoToken).toUpperCase() : 'SOL';
    return {
      id,
      name: 'Crypto',
      detail: `Solana ${token}`,
      badgeVariant: 'success',
      Icon: Coins,
    };
  }
  return {
    id,
    name: 'Stripe',
    detail: 'Carte Bancaire',
    badgeVariant: 'indigo',
    Icon: CreditCard,
  };
}

export function TransactionsTable({
  transactions = [],
  locations = [],
  title = 'Transactions Récentes',
  description = 'Historique détaillé des paiements Wi-Fi via Stripe, PayPal et Crypto',
  currencySymbol = '€',
  pageSize = 8,
  className = '',
  onViewReceipt,
  onDownloadReceipt,
  onViewAll,
}: TransactionsTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [currentPage, setCurrentPage] = useState(1);

  const locationMap = useMemo(() => {
    const map = new Map<string, TransactionsLocation>();
    locations.forEach((loc) => map.set(loc.id, loc));
    return map;
  }, [locations]);

  const processedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = transactions.filter((tx) => {
      const platform = classifyPaymentGateway(tx);
      if (platformFilter !== 'all' && platform !== platformFilter) {
        return false;
      }

      const statusCat = normalizeStatusCategory(tx);
      if (statusFilter !== 'all' && statusCat !== statusFilter) {
        return false;
      }

      if (!q) return true;

      const loc = tx.locationId ? locationMap.get(String(tx.locationId)) : undefined;
      const searchable = [
        tx.id,
        tx.sessionId,
        tx.paymentReference,
        tx.customerEmail,
        tx.voucherCode,
        tx.planName,
        tx.passName,
        tx.locationName,
        loc?.name,
        platform,
        tx.cryptoToken,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(q);
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortField === 'amount') {
        const diff = (Number(a.amount) || 0) - (Number(b.amount) || 0);
        return sortDirection === 'asc' ? diff : -diff;
      }
      const dateA = parseTransactionDate(a.createdAt)?.getTime() ?? 0;
      const dateB = parseTransactionDate(b.createdAt)?.getTime() ?? 0;
      return sortDirection === 'asc' ? dateA - dateB : dateB - dateA;
    });

    return sorted;
  }, [transactions, locationMap, searchQuery, platformFilter, statusFilter, sortField, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(processedRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const visibleRows = processedRows.slice(startIdx, startIdx + pageSize);

  const handleToggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
    setCurrentPage(1);
  };

  const handleFilterChange = (setter: () => void) => {
    setter();
    setCurrentPage(1);
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || platformFilter !== 'all' || statusFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setPlatformFilter('all');
    setStatusFilter('all');
    setCurrentPage(1);
  };

  const showActions = Boolean(onViewReceipt || onDownloadReceipt);

  return (
    <Card className={`bg-white/95 dark:bg-white/5 backdrop-blur-md border-slate-200 dark:border-white/10 ${className}`}>
      <CardHeader className="pb-4 border-b border-border">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/20">
              <Receipt size={18} />
            </div>
            <div>
              <CardTitle className="text-lg text-slate-900 dark:text-white flex items-center gap-2">
                {title}
                <span className="text-xs font-mono font-medium text-muted-foreground tabular-nums">
                  ({processedRows.length})
                </span>
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm mt-0.5">
                {description}
              </CardDescription>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-2"
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <div className="relative w-full sm:w-52">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => handleFilterChange(() => setSearchQuery(e.target.value))}
                placeholder="Réf., pass, client..."
                aria-label="Rechercher une transaction"
                className="pl-8 h-9 text-xs bg-slate-50/70 dark:bg-black/20"
              />
            </div>

            <div className="w-[140px]">
              <Select
                value={platformFilter}
                onValueChange={(val) => handleFilterChange(() => setPlatformFilter(val as PlatformFilter))}
              >
                <SelectTrigger aria-label="Filtrer par plateforme" className="bg-slate-50/70 dark:bg-black/20">
                  <SelectValue placeholder="Plateforme" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes plateformes</SelectItem>
                  <SelectItem value="stripe">Stripe</SelectItem>
                  <SelectItem value="paypal">PayPal</SelectItem>
                  <SelectItem value="crypto">Crypto</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-[130px]">
              <Select
                value={statusFilter}
                onValueChange={(val) => handleFilterChange(() => setStatusFilter(val as StatusFilter))}
              >
                <SelectTrigger aria-label="Filtrer par statut" className="bg-slate-50/70 dark:bg-black/20">
                  <SelectValue placeholder="Statut" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous statuts</SelectItem>
                  <SelectItem value="settled">Réussi</SelectItem>
                  <SelectItem value="pending">En attente</SelectItem>
                  <SelectItem value="failed">Échoué</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
                className="text-xs"
              >
                Réinitialiser
              </Button>
            )}

            {onViewAll && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onViewAll}
                className="text-indigo-600 dark:text-indigo-400"
              >
                Tout voir
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <Table>
          <TableHeader className="bg-slate-50/80 dark:bg-white/[0.03]">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-6">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => handleToggleSort('date')}
                  className="inline-flex items-center gap-1.5 font-semibold text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  Date
                  <ArrowUpDown className="h-3.5 w-3.5 opacity-70" />
                </button>
              </TableHead>
              <TableHead>Plateforme</TableHead>
              <TableHead>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => handleToggleSort('amount')}
                  className="inline-flex items-center gap-1.5 font-semibold text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  Montant
                  <ArrowUpDown className="h-3.5 w-3.5 opacity-70" />
                </button>
              </TableHead>
              <TableHead>Statut</TableHead>
              {showActions && <TableHead className="pr-6 text-right">Reçu</TableHead>}
            </TableRow>
          </TableHeader>

          <TableBody>
            {visibleRows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={showActions ? 5 : 4}
                  className="h-36 text-center text-muted-foreground text-sm px-6"
                >
                  {transactions.length === 0 ? (
                    'Aucun paiement enregistré pour le moment. Les règlements Stripe, PayPal et Crypto apparaîtront ici en temps réel.'
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <span>Aucune transaction ne correspond aux filtres sélectionnés.</span>
                      {hasActiveFilters && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={handleResetFilters}
                        >
                          Effacer les filtres
                        </Button>
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              visibleRows.map((tx, idx) => {
                const parsedDate = parseTransactionDate(tx.createdAt);
                const platform = getPlatformMeta(tx);
                const PlatformIcon = platform.Icon;
                const statusCat = normalizeStatusCategory(tx);
                const loc = tx.locationId ? locationMap.get(String(tx.locationId)) : undefined;
                const passOrLocation = [
                  tx.planName || tx.passName,
                  loc?.name || tx.locationName,
                ]
                  .filter(Boolean)
                  .join(' · ');

                const reference = String(
                  tx.paymentReference || tx.sessionId || tx.voucherCode || tx.id || ''
                );
                const shortRef = reference
                  ? reference.length > 18
                    ? `${reference.slice(0, 10)}…${reference.slice(-4)}`
                    : reference
                  : '—';

                return (
                  <TableRow key={tx.id || `${reference}_${idx}`}>
                    {/* Date */}
                    <TableCell className="pl-6">
                      <div className="font-medium text-slate-900 dark:text-white text-xs sm:text-sm tabular-nums">
                        {parsedDate
                          ? parsedDate.toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : 'Date inconnue'}
                      </div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                        {parsedDate && (
                          <span className="font-mono tabular-nums">
                            {parsedDate.toLocaleTimeString('fr-FR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                        {passOrLocation && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[200px]">{passOrLocation}</span>
                          </>
                        )}
                      </div>
                    </TableCell>

                    {/* Platform (Stripe / PayPal / Crypto) */}
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Badge variant={platform.badgeVariant}>
                          <PlatformIcon className="h-3 w-3 shrink-0" />
                          <span>{platform.name}</span>
                        </Badge>
                        <span className="text-[11px] text-muted-foreground hidden sm:inline">
                          {platform.detail}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground mt-1">
                        {shortRef}
                      </div>
                    </TableCell>

                    {/* Amount */}
                    <TableCell>
                      <div className="font-semibold font-mono tabular-nums text-slate-900 dark:text-white text-sm">
                        {currencySymbol}
                        {Number(tx.amount || 0).toFixed(2)}
                      </div>
                      {platform.id === 'crypto' &&
                        tx.cryptoAmount !== null &&
                        tx.cryptoAmount !== undefined && (
                          <div className="text-[11px] font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {Number(tx.cryptoAmount)} {tx.cryptoToken || 'SOL'}
                          </div>
                        )}
                    </TableCell>

                    {/* Status */}
                    <TableCell>
                      {statusCat === 'settled' && (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Réussi</span>
                        </Badge>
                      )}
                      {statusCat === 'pending' && (
                        <Badge variant="warning">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>En attente</span>
                        </Badge>
                      )}
                      {statusCat === 'failed' && (
                        <Badge variant="destructive">
                          <XCircle className="h-3 w-3 shrink-0" />
                          <span>{tx.status ? String(tx.status) : 'Échoué'}</span>
                        </Badge>
                      )}
                    </TableCell>

                    {/* Actions */}
                    {showActions && (
                      <TableCell className="pr-6 text-right">
                        <div
                          className="flex items-center justify-end gap-1.5"
                          onPointerDown={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}
                        >
                          {onViewReceipt && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => onViewReceipt(tx)}
                              title="Aperçu du reçu"
                            >
                              <FileText className="h-3.5 w-3.5 text-indigo-500" />
                              <span className="hidden sm:inline">Reçu</span>
                            </Button>
                          )}
                          {onDownloadReceipt && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => onDownloadReceipt(tx)}
                              title="Télécharger le PDF"
                              aria-label="Télécharger le reçu PDF"
                            >
                              <Download className="h-3.5 w-3.5 text-muted-foreground" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {processedRows.length > pageSize && (
          <div className="flex items-center justify-between px-6 py-3.5 border-t border-border text-xs text-muted-foreground">
            <span className="font-mono tabular-nums">
              {startIdx + 1}–{Math.min(startIdx + pageSize, processedRows.length)} sur{' '}
              {processedRows.length}
            </span>
            <div
              className="flex items-center gap-1.5"
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Précédent</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>Suivant</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default TransactionsTable;
