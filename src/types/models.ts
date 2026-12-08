export type SyncStatus = 'pending' | 'synced' | 'error';

export type TransactionType = 'debt' | 'payment';

export type SupportedLanguage = 'es' | 'en';

export type CurrencyCode = 'COP' | 'USD' | 'MXN' | 'EUR' | 'PEN';

export type DebtorFilter = 'all' | 'with_debt' | 'settled';

export type SyncBadgeState = 'local' | 'synced' | 'pending' | 'syncing' | 'error';

export interface Debtor {
  id: string;
  business_id: string | null;
  name: string;
  nickname: string | null;
  phone: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_status: SyncStatus;
}

/**
 * Debtor enriched with its calculated balance from active transactions.
 * `balance` is stored in integer centésimas (value * 100):
 *  - > 0: pending debt
 *  - === 0: settled
 *  - < 0: credit in favor of the debtor (saldo a favor)
 */
export interface DebtorWithBalance extends Debtor {
  balance: number;
  last_transaction_at: string | null;
}

export interface Transaction {
  id: string;
  debtor_id: string;
  business_id: string | null;
  type: TransactionType;
  /** Positive integer in centésimas (value * 100). Never floating point. */
  amount: number;
  detail: string;
  /** Relative path inside app document directory (e.g. `evidence/<id>.jpg`). */
  photo_local_uri: string | null;
  photo_remote_path: string | null;
  occurred_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_status: SyncStatus;
}

export interface CreateDebtorInput {
  name: string;
  nickname?: string | null;
  phone?: string | null;
  notes?: string | null;
  business_id?: string | null;
}

export interface UpdateDebtorInput {
  name?: string;
  nickname?: string | null;
  phone?: string | null;
  notes?: string | null;
}

export interface CreateTransactionInput {
  debtor_id: string;
  type: TransactionType;
  /** Positive integer in centésimas (value * 100). */
  amount: number;
  detail: string;
  photo_local_uri?: string | null;
  photo_remote_path?: string | null;
  occurred_at?: string;
  business_id?: string | null;
}

export interface UpdateTransactionInput {
  type?: TransactionType;
  /** Positive integer in centésimas (value * 100). */
  amount?: number;
  detail?: string;
  photo_local_uri?: string | null;
  photo_remote_path?: string | null;
  occurred_at?: string;
}

export interface GlobalBalanceSummary {
  /** Sum of positive debtor balances only (in centésimas). */
  totalReceivable: number;
  debtorsWithDebtCount: number;
  totalDebtorsCount: number;
}

export interface AppSettings {
  sync_enabled: boolean;
  last_sync_at: string | null;
  language: SupportedLanguage;
  currency_code: CurrencyCode;
  default_country_code: string;
  pin_enabled: boolean;
  biometrics_enabled: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  sync_enabled: false,
  last_sync_at: null,
  language: 'es',
  currency_code: 'COP',
  default_country_code: '57',
  pin_enabled: false,
  biometrics_enabled: false,
};
