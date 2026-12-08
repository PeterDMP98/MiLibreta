import type {
  CreateTransactionInput,
  Transaction,
  UpdateTransactionInput,
} from '../types/models';
import { generateUuid, getDatabase, nowIsoUtc, type SQLiteBindValue } from './sqlite';

function assertPositiveIntegerAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('Transaction amount must be a positive integer in centésimas.');
  }
}

export async function createTransaction(input: CreateTransactionInput): Promise<Transaction> {
  assertPositiveIntegerAmount(input.amount);

  const detail = input.detail.trim();
  if (!detail) {
    throw new Error('Transaction detail is required.');
  }

  const db = await getDatabase();
  const debtor = await db.getFirstAsync<{ id: string; business_id: string | null }>(
    'SELECT id, business_id FROM debtors WHERE id = ? AND deleted_at IS NULL;',
    [input.debtor_id],
  );

  if (!debtor) {
    throw new Error(`Active debtor not found: ${input.debtor_id}`);
  }

  const now = nowIsoUtc();
  const transaction: Transaction = {
    id: generateUuid(),
    debtor_id: input.debtor_id,
    business_id: input.business_id ?? debtor.business_id ?? null,
    type: input.type,
    amount: input.amount,
    detail,
    photo_local_uri: input.photo_local_uri ?? null,
    photo_remote_path: input.photo_remote_path ?? null,
    occurred_at: input.occurred_at ?? now,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    sync_status: 'pending',
  };

  await db.runAsync(
    `INSERT INTO transactions (
      id, debtor_id, business_id, type, amount, detail,
      photo_local_uri, photo_remote_path, occurred_at,
      created_at, updated_at, deleted_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      transaction.id,
      transaction.debtor_id,
      transaction.business_id,
      transaction.type,
      transaction.amount,
      transaction.detail,
      transaction.photo_local_uri,
      transaction.photo_remote_path,
      transaction.occurred_at,
      transaction.created_at,
      transaction.updated_at,
      transaction.deleted_at,
      transaction.sync_status,
    ],
  );

  return transaction;
}

export async function getTransactionById(id: string): Promise<Transaction | null> {
  const db = await getDatabase();
  return db.getFirstAsync<Transaction>(
    'SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL;',
    [id],
  );
}

export interface ListTransactionsOptions {
  limit?: number;
}

export async function listTransactionsByDebtor(
  debtorId: string,
  options: ListTransactionsOptions = {},
): Promise<Transaction[]> {
  const db = await getDatabase();
  const params: SQLiteBindValue[] = [debtorId];
  let limitClause = '';

  if (options.limit !== undefined && Number.isSafeInteger(options.limit) && options.limit > 0) {
    limitClause = 'LIMIT ?';
    params.push(options.limit);
  }

  return db.getAllAsync<Transaction>(
    `SELECT t.*
     FROM transactions t
     INNER JOIN debtors d ON d.id = t.debtor_id AND d.deleted_at IS NULL
     WHERE t.debtor_id = ? AND t.deleted_at IS NULL
     ORDER BY t.occurred_at DESC, t.created_at DESC
     ${limitClause};`,
    params,
  );
}

export async function updateTransaction(
  id: string,
  input: UpdateTransactionInput,
): Promise<Transaction> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<Transaction>(
    'SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL;',
    [id],
  );

  if (!existing) {
    throw new Error(`Active transaction not found: ${id}`);
  }

  const nextAmount = input.amount !== undefined ? input.amount : existing.amount;
  assertPositiveIntegerAmount(nextAmount);

  const nextDetail = input.detail !== undefined ? input.detail.trim() : existing.detail;
  if (!nextDetail) {
    throw new Error('Transaction detail is required.');
  }

  const updated: Transaction = {
    ...existing,
    type: input.type ?? existing.type,
    amount: nextAmount,
    detail: nextDetail,
    photo_local_uri:
      input.photo_local_uri !== undefined ? input.photo_local_uri : existing.photo_local_uri,
    photo_remote_path:
      input.photo_remote_path !== undefined ? input.photo_remote_path : existing.photo_remote_path,
    occurred_at: input.occurred_at ?? existing.occurred_at,
    updated_at: nowIsoUtc(),
    sync_status: 'pending',
  };

  await db.runAsync(
    `UPDATE transactions
     SET type = ?, amount = ?, detail = ?,
         photo_local_uri = ?, photo_remote_path = ?,
         occurred_at = ?, updated_at = ?, sync_status = ?
     WHERE id = ? AND deleted_at IS NULL;`,
    [
      updated.type,
      updated.amount,
      updated.detail,
      updated.photo_local_uri,
      updated.photo_remote_path,
      updated.occurred_at,
      updated.updated_at,
      updated.sync_status,
      id,
    ],
  );

  return updated;
}

export async function softDeleteTransaction(id: string): Promise<void> {
  const db = await getDatabase();
  const now = nowIsoUtc();

  await db.runAsync(
    `UPDATE transactions
     SET deleted_at = ?, updated_at = ?, sync_status = 'pending'
     WHERE id = ? AND deleted_at IS NULL;`,
    [now, now, id],
  );
}

export async function getDebtorBalance(debtorId: string): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ balance: number | null }>(
    `SELECT COALESCE(
       SUM(
         CASE
           WHEN t.type = 'debt' THEN t.amount
           WHEN t.type = 'payment' THEN -t.amount
           ELSE 0
         END
       ),
       0
     ) AS balance
     FROM transactions t
     INNER JOIN debtors d ON d.id = t.debtor_id AND d.deleted_at IS NULL
     WHERE t.debtor_id = ? AND t.deleted_at IS NULL;`,
    [debtorId],
  );

  return Number(row?.balance ?? 0);
}
