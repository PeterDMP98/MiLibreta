import type {
  CreateDebtorInput,
  Debtor,
  DebtorFilter,
  DebtorWithBalance,
  GlobalBalanceSummary,
  UpdateDebtorInput,
} from '../types/models';
import { extractDigits, normalizeForSearch } from '../utils/text';
import { generateUuid, getDatabase, nowIsoUtc } from './sqlite';

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

interface DebtorBalanceRow extends Debtor {
  balance: number | null;
  last_transaction_at: string | null;
}

function mapDebtorWithBalance(row: DebtorBalanceRow): DebtorWithBalance {
  return {
    ...row,
    balance: Number(row.balance ?? 0),
    last_transaction_at: row.last_transaction_at ?? null,
  };
}

export async function createDebtor(input: CreateDebtorInput): Promise<Debtor> {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Debtor name is required.');
  }

  const db = await getDatabase();
  const now = nowIsoUtc();
  const debtor: Debtor = {
    id: generateUuid(),
    business_id: input.business_id ?? null,
    name,
    nickname: normalizeOptionalText(input.nickname),
    phone: normalizeOptionalText(input.phone),
    notes: normalizeOptionalText(input.notes),
    created_at: now,
    updated_at: now,
    deleted_at: null,
    sync_status: 'pending',
  };

  await db.runAsync(
    `INSERT INTO debtors (
      id, business_id, name, nickname, phone, notes,
      created_at, updated_at, deleted_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      debtor.id,
      debtor.business_id,
      debtor.name,
      debtor.nickname,
      debtor.phone,
      debtor.notes,
      debtor.created_at,
      debtor.updated_at,
      debtor.deleted_at,
      debtor.sync_status,
    ],
  );

  return debtor;
}

export async function updateDebtor(id: string, input: UpdateDebtorInput): Promise<Debtor> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<Debtor>(
    'SELECT * FROM debtors WHERE id = ? AND deleted_at IS NULL;',
    [id],
  );

  if (!existing) {
    throw new Error(`Active debtor not found: ${id}`);
  }

  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  if (!nextName) {
    throw new Error('Debtor name is required.');
  }

  const updated: Debtor = {
    ...existing,
    name: nextName,
    nickname:
      input.nickname !== undefined ? normalizeOptionalText(input.nickname) : existing.nickname,
    phone: input.phone !== undefined ? normalizeOptionalText(input.phone) : existing.phone,
    notes: input.notes !== undefined ? normalizeOptionalText(input.notes) : existing.notes,
    updated_at: nowIsoUtc(),
    sync_status: 'pending',
  };

  await db.runAsync(
    `UPDATE debtors
     SET name = ?, nickname = ?, phone = ?, notes = ?, updated_at = ?, sync_status = ?
     WHERE id = ? AND deleted_at IS NULL;`,
    [
      updated.name,
      updated.nickname,
      updated.phone,
      updated.notes,
      updated.updated_at,
      updated.sync_status,
      id,
    ],
  );

  return updated;
}

/**
 * Soft deletes a debtor and cascades soft delete to all their active transactions
 * within a single SQLite transaction.
 */
export async function softDeleteDebtor(id: string): Promise<void> {
  const db = await getDatabase();
  const now = nowIsoUtc();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE debtors
       SET deleted_at = ?, updated_at = ?, sync_status = 'pending'
       WHERE id = ? AND deleted_at IS NULL;`,
      [now, now, id],
    );

    await db.runAsync(
      `UPDATE transactions
       SET deleted_at = ?, updated_at = ?, sync_status = 'pending'
       WHERE debtor_id = ? AND deleted_at IS NULL;`,
      [now, now, id],
    );
  });
}

export async function getDebtorById(id: string): Promise<DebtorWithBalance | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<DebtorBalanceRow>(
    `SELECT
       d.*,
       COALESCE(
         SUM(
           CASE
             WHEN t.type = 'debt' THEN t.amount
             WHEN t.type = 'payment' THEN -t.amount
             ELSE 0
           END
         ),
         0
       ) AS balance,
       MAX(t.occurred_at) AS last_transaction_at
     FROM debtors d
     LEFT JOIN transactions t
       ON t.debtor_id = d.id AND t.deleted_at IS NULL
     WHERE d.id = ? AND d.deleted_at IS NULL
     GROUP BY d.id;`,
    [id],
  );

  return row ? mapDebtorWithBalance(row) : null;
}

export interface ListDebtorsOptions {
  search?: string;
  filter?: DebtorFilter;
}

export async function listDebtors(
  options: ListDebtorsOptions = {},
): Promise<DebtorWithBalance[]> {
  const db = await getDatabase();
  const search = options.search?.trim() ?? '';
  const filter: DebtorFilter = options.filter ?? 'all';

  let havingClause = '';
  if (filter === 'with_debt') {
    havingClause = 'HAVING balance > 0';
  } else if (filter === 'settled') {
    havingClause = 'HAVING balance <= 0';
  }

  const rows = await db.getAllAsync<DebtorBalanceRow>(
    `SELECT
       d.*,
       COALESCE(
         SUM(
           CASE
             WHEN t.type = 'debt' THEN t.amount
             WHEN t.type = 'payment' THEN -t.amount
             ELSE 0
           END
         ),
         0
       ) AS balance,
       MAX(t.occurred_at) AS last_transaction_at
     FROM debtors d
     LEFT JOIN transactions t
       ON t.debtor_id = d.id AND t.deleted_at IS NULL
     WHERE d.deleted_at IS NULL
     GROUP BY d.id
     ${havingClause}
     ORDER BY
       CASE WHEN balance > 0 THEN 0 ELSE 1 END ASC,
       COALESCE(last_transaction_at, d.created_at) DESC,
       LOWER(d.name) ASC;`,
  );

  const mapped = rows.map(mapDebtorWithBalance);

  if (search.length === 0) {
    return mapped;
  }

  const normalizedQuery = normalizeForSearch(search);
  const queryDigits = extractDigits(search);

  return mapped.filter((debtor) => {
    if (normalizeForSearch(debtor.name).includes(normalizedQuery)) {
      return true;
    }
    if (debtor.nickname && normalizeForSearch(debtor.nickname).includes(normalizedQuery)) {
      return true;
    }
    if (debtor.phone) {
      if (normalizeForSearch(debtor.phone).includes(normalizedQuery)) {
        return true;
      }
      if (queryDigits.length > 0 && extractDigits(debtor.phone).includes(queryDigits)) {
        return true;
      }
    }
    return false;
  });
}

/**
 * Computes global receivables summing ONLY positive debtor balances (> 0),
 * so customer credits (overpayments) never mask another debtor's balance.
 */
export async function getGlobalBalanceSummary(): Promise<GlobalBalanceSummary> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{
    total_receivable: number | null;
    debtors_with_debt_count: number | null;
    total_debtors_count: number | null;
  }>(
    `SELECT
       COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) AS total_receivable,
       COALESCE(SUM(CASE WHEN balance > 0 THEN 1 ELSE 0 END), 0) AS debtors_with_debt_count,
       COUNT(*) AS total_debtors_count
     FROM (
       SELECT
         d.id,
         COALESCE(
           SUM(
             CASE
               WHEN t.type = 'debt' THEN t.amount
               WHEN t.type = 'payment' THEN -t.amount
               ELSE 0
             END
           ),
           0
         ) AS balance
       FROM debtors d
       LEFT JOIN transactions t
         ON t.debtor_id = d.id AND t.deleted_at IS NULL
       WHERE d.deleted_at IS NULL
       GROUP BY d.id
     );`,
  );

  return {
    totalReceivable: Number(row?.total_receivable ?? 0),
    debtorsWithDebtCount: Number(row?.debtors_with_debt_count ?? 0),
    totalDebtorsCount: Number(row?.total_debtors_count ?? 0),
  };
}

export async function countPendingSyncRecords(): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ total: number | null }>(
    `SELECT
       (SELECT COUNT(*) FROM debtors WHERE sync_status = 'pending') +
       (SELECT COUNT(*) FROM transactions WHERE sync_status = 'pending') AS total;`,
  );
  return Number(row?.total ?? 0);
}
