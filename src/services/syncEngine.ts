import { Directory, File, Paths } from 'expo-file-system';

import { countPendingSyncRecords } from '../db/debtorRepo';
import { getDatabase, getSettingValue, setAppSetting } from '../db/sqlite';
import { useAppStore } from '../store/useAppStore';
import type { Debtor, Transaction } from '../types/models';
import {
  EVIDENCE_FOLDER,
  localPhotoExists,
  resolveLocalPhotoUri,
} from './photoService';
import { EVIDENCE_BUCKET, getSupabaseClient } from './supabase';

export interface RemoteDebtorRow {
  id: string;
  business_id: string;
  name: string;
  nickname: string | null;
  phone: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  server_updated_at?: string;
  deleted_at: string | null;
}

export interface RemoteTransactionRow {
  id: string;
  debtor_id: string;
  business_id: string;
  type: 'debt' | 'payment';
  amount: number;
  detail: string;
  photo_remote_path: string | null;
  occurred_at: string;
  created_at: string;
  updated_at: string;
  server_updated_at?: string;
  deleted_at: string | null;
}

export interface RemoteSyncTransport {
  upsertDebtors(rows: RemoteDebtorRow[]): Promise<void>;
  uploadEvidencePhoto(remotePath: string, localUri: string): Promise<void>;
  upsertTransactions(rows: RemoteTransactionRow[]): Promise<void>;
  pullDebtorsSince(businessId: string, cursor: string | null): Promise<RemoteDebtorRow[]>;
  pullTransactionsSince(
    businessId: string,
    cursor: string | null,
  ): Promise<RemoteTransactionRow[]>;
  createSignedPhotoUrl(remotePath: string): Promise<string | null>;
}

/**
 * Deterministic Last-Write-Wins comparison using UTC timestamps.
 * Returns `true` when the remote record is strictly newer than the local record.
 */
export function shouldApplyRemoteRecord(
  localUpdatedAt: string,
  remoteUpdatedAt: string,
): boolean {
  const localMs = Date.parse(localUpdatedAt);
  const remoteMs = Date.parse(remoteUpdatedAt);

  if (Number.isNaN(remoteMs)) {
    return false;
  }
  if (Number.isNaN(localMs)) {
    return true;
  }
  return remoteMs > localMs;
}

/**
 * Adopts local-only records (`business_id IS NULL`) into the authenticated business
 * and marks them as pending so they upload on the next sync.
 */
export async function adoptLocalRecordsForBusiness(businessId: string): Promise<void> {
  const db = await getDatabase();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE debtors
       SET business_id = ?, sync_status = 'pending'
       WHERE business_id IS NULL;`,
      [businessId],
    );
    await db.runAsync(
      `UPDATE transactions
       SET business_id = ?, sync_status = 'pending'
       WHERE business_id IS NULL;`,
      [businessId],
    );
  });
}

export async function applyPulledDebtor(
  remote: RemoteDebtorRow,
): Promise<'inserted' | 'updated' | 'skipped'> {
  const db = await getDatabase();
  const local = await db.getFirstAsync<Debtor>('SELECT * FROM debtors WHERE id = ?;', [
    remote.id,
  ]);

  if (!local) {
    await db.runAsync(
      `INSERT INTO debtors (
        id, business_id, name, nickname, phone, notes,
        created_at, updated_at, deleted_at, sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced');`,
      [
        remote.id,
        remote.business_id,
        remote.name,
        remote.nickname,
        remote.phone,
        remote.notes,
        remote.created_at,
        remote.updated_at,
        remote.deleted_at,
      ],
    );
    return 'inserted';
  }

  if (!shouldApplyRemoteRecord(local.updated_at, remote.updated_at)) {
    return 'skipped';
  }

  await db.runAsync(
    `UPDATE debtors
     SET business_id = ?, name = ?, nickname = ?, phone = ?, notes = ?,
         updated_at = ?, deleted_at = ?, sync_status = 'synced'
     WHERE id = ?;`,
    [
      remote.business_id,
      remote.name,
      remote.nickname,
      remote.phone,
      remote.notes,
      remote.updated_at,
      remote.deleted_at,
      remote.id,
    ],
  );
  return 'updated';
}

export async function applyPulledTransaction(
  remote: RemoteTransactionRow,
): Promise<'inserted' | 'updated' | 'skipped'> {
  const db = await getDatabase();

  // Ensure parent debtor exists locally before inserting transaction (FK safety)
  const parentDebtor = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM debtors WHERE id = ?;',
    [remote.debtor_id],
  );
  if (!parentDebtor) {
    return 'skipped';
  }

  const local = await db.getFirstAsync<Transaction>(
    'SELECT * FROM transactions WHERE id = ?;',
    [remote.id],
  );

  if (!local) {
    await db.runAsync(
      `INSERT INTO transactions (
        id, debtor_id, business_id, type, amount, detail,
        photo_local_uri, photo_remote_path, occurred_at,
        created_at, updated_at, deleted_at, sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 'synced');`,
      [
        remote.id,
        remote.debtor_id,
        remote.business_id,
        remote.type,
        Number(remote.amount),
        remote.detail,
        remote.photo_remote_path,
        remote.occurred_at,
        remote.created_at,
        remote.updated_at,
        remote.deleted_at,
      ],
    );
    return 'inserted';
  }

  if (!shouldApplyRemoteRecord(local.updated_at, remote.updated_at)) {
    return 'skipped';
  }

  // Keep cached local photo only if the remote photo path is unchanged
  const nextLocalPhotoUri =
    remote.photo_remote_path && remote.photo_remote_path === local.photo_remote_path
      ? local.photo_local_uri
      : null;

  await db.runAsync(
    `UPDATE transactions
     SET business_id = ?, type = ?, amount = ?, detail = ?,
         photo_local_uri = ?, photo_remote_path = ?, occurred_at = ?,
         updated_at = ?, deleted_at = ?, sync_status = 'synced'
     WHERE id = ?;`,
    [
      remote.business_id,
      remote.type,
      Number(remote.amount),
      remote.detail,
      nextLocalPhotoUri,
      remote.photo_remote_path,
      remote.occurred_at,
      remote.updated_at,
      remote.deleted_at,
      remote.id,
    ],
  );
  return 'updated';
}

export function createSupabaseSyncTransport(): RemoteSyncTransport {
  const getClientOrThrow = () => {
    const client = getSupabaseClient();
    if (!client) {
      throw new Error('Supabase is not configured.');
    }
    return client;
  };

  return {
    async upsertDebtors(rows: RemoteDebtorRow[]): Promise<void> {
      if (rows.length === 0) {
        return;
      }
      const client = getClientOrThrow();
      const { error } = await client.from('debtors').upsert(rows, { onConflict: 'id' });
      if (error) {
        throw new Error(error.message);
      }
    },

    async uploadEvidencePhoto(remotePath: string, localUri: string): Promise<void> {
      const client = getClientOrThrow();
      const localFile = new File(localUri);
      if (!localFile.exists) {
        return;
      }
      const bytes = await localFile.bytes();
      const { error } = await client.storage.from(EVIDENCE_BUCKET).upload(remotePath, bytes, {
        contentType: 'image/jpeg',
        upsert: true,
      });
      if (error) {
        throw new Error(error.message);
      }
    },

    async upsertTransactions(rows: RemoteTransactionRow[]): Promise<void> {
      if (rows.length === 0) {
        return;
      }
      const client = getClientOrThrow();
      const { error } = await client
        .from('transactions')
        .upsert(rows, { onConflict: 'id' });
      if (error) {
        throw new Error(error.message);
      }
    },

    async pullDebtorsSince(
      businessId: string,
      cursor: string | null,
    ): Promise<RemoteDebtorRow[]> {
      const client = getClientOrThrow();
      let query = client
        .from('debtors')
        .select(
          'id, business_id, name, nickname, phone, notes, created_at, updated_at, server_updated_at, deleted_at',
        )
        .eq('business_id', businessId)
        .order('server_updated_at', { ascending: true });

      if (cursor) {
        query = query.gt('server_updated_at', cursor);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(error.message);
      }
      return (data ?? []) as RemoteDebtorRow[];
    },

    async pullTransactionsSince(
      businessId: string,
      cursor: string | null,
    ): Promise<RemoteTransactionRow[]> {
      const client = getClientOrThrow();
      let query = client
        .from('transactions')
        .select(
          'id, debtor_id, business_id, type, amount, detail, photo_remote_path, occurred_at, created_at, updated_at, server_updated_at, deleted_at',
        )
        .eq('business_id', businessId)
        .order('server_updated_at', { ascending: true });

      if (cursor) {
        query = query.gt('server_updated_at', cursor);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(error.message);
      }
      return (data ?? []) as RemoteTransactionRow[];
    },

    async createSignedPhotoUrl(remotePath: string): Promise<string | null> {
      const client = getClientOrThrow();
      const { data, error } = await client.storage
        .from(EVIDENCE_BUCKET)
        .createSignedUrl(remotePath, 120);
      if (error || !data?.signedUrl) {
        return null;
      }
      return data.signedUrl;
    },
  };
}

export interface SyncRunSummary {
  pushedDebtors: number;
  uploadedPhotos: number;
  pushedTransactions: number;
  pulledDebtors: number;
  pulledTransactions: number;
  lastSyncAt: string;
}

function pickMaxIsoTimestamp(current: string | null, candidates: (string | undefined)[]): string {
  let maxVal = current;
  let maxMs = current ? Date.parse(current) : Number.NEGATIVE_INFINITY;

  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }
    const ms = Date.parse(candidate);
    if (!Number.isNaN(ms) && ms > maxMs) {
      maxMs = ms;
      maxVal = candidate;
    }
  }

  return maxVal ?? new Date().toISOString();
}

/**
 * Executes the strict offline-first sync pipeline:
 * 1. Adopt local-only records (`business_id IS NULL`)
 * 2. Push pending debtors
 * 3. Upload pending evidence photos to private bucket `evidence-photos`
 * 4. Push pending transactions
 * 5. Incremental Pull via `server_updated_at > last_sync_at` with LWW by `updated_at`
 */
export async function runSyncPipeline(
  businessId: string,
  transport: RemoteSyncTransport,
): Promise<SyncRunSummary> {
  const db = await getDatabase();

  // 1. Adopt local-only records
  await adoptLocalRecordsForBusiness(businessId);

  // 2. Push pending debtors
  const pendingDebtors = await db.getAllAsync<Debtor>(
    `SELECT * FROM debtors
     WHERE business_id = ? AND sync_status IN ('pending', 'error')
     ORDER BY updated_at ASC;`,
    [businessId],
  );

  if (pendingDebtors.length > 0) {
    const debtorPayload: RemoteDebtorRow[] = pendingDebtors.map((d) => ({
      id: d.id,
      business_id: businessId,
      name: d.name,
      nickname: d.nickname,
      phone: d.phone,
      notes: d.notes,
      created_at: d.created_at,
      updated_at: d.updated_at,
      deleted_at: d.deleted_at,
    }));

    await transport.upsertDebtors(debtorPayload);

    await db.withTransactionAsync(async () => {
      for (const d of pendingDebtors) {
        await db.runAsync(
          `UPDATE debtors
           SET sync_status = 'synced'
           WHERE id = ? AND updated_at = ?;`,
          [d.id, d.updated_at],
        );
      }
    });
  }

  // 3. Push evidence photos for active pending transactions missing photo_remote_path
  const pendingTransactions = await db.getAllAsync<Transaction>(
    `SELECT * FROM transactions
     WHERE business_id = ? AND sync_status IN ('pending', 'error')
     ORDER BY updated_at ASC;`,
    [businessId],
  );

  let uploadedPhotos = 0;
  for (const tx of pendingTransactions) {
    if (tx.deleted_at === null && tx.photo_local_uri && !tx.photo_remote_path) {
      const localUri = resolveLocalPhotoUri(tx.photo_local_uri);
      if (localUri) {
        const remotePath = `${businessId}/${tx.id}.jpg`;
        await transport.uploadEvidencePhoto(remotePath, localUri);
        tx.photo_remote_path = remotePath;
        await db.runAsync(
          'UPDATE transactions SET photo_remote_path = ? WHERE id = ?;',
          [remotePath, tx.id],
        );
        uploadedPhotos += 1;
      }
    }
  }

  // 4. Push pending transactions
  if (pendingTransactions.length > 0) {
    const txPayload: RemoteTransactionRow[] = pendingTransactions.map((tx) => ({
      id: tx.id,
      debtor_id: tx.debtor_id,
      business_id: businessId,
      type: tx.type,
      amount: tx.amount,
      detail: tx.detail,
      photo_remote_path: tx.photo_remote_path,
      occurred_at: tx.occurred_at,
      created_at: tx.created_at,
      updated_at: tx.updated_at,
      deleted_at: tx.deleted_at,
    }));

    await transport.upsertTransactions(txPayload);

    await db.withTransactionAsync(async () => {
      for (const tx of pendingTransactions) {
        await db.runAsync(
          `UPDATE transactions
           SET sync_status = 'synced'
           WHERE id = ? AND updated_at = ?;`,
          [tx.id, tx.updated_at],
        );
      }
    });
  }

  // 5. Incremental Pull via server_updated_at > last_sync_at
  const lastSyncCursor = await getSettingValue('last_sync_at');
  const remoteDebtors = await transport.pullDebtorsSince(businessId, lastSyncCursor);
  const remoteTransactions = await transport.pullTransactionsSince(
    businessId,
    lastSyncCursor,
  );

  let pulledDebtors = 0;
  let pulledTransactions = 0;

  for (const remoteDebtor of remoteDebtors) {
    const outcome = await applyPulledDebtor(remoteDebtor);
    if (outcome !== 'skipped') {
      pulledDebtors += 1;
    }
  }

  for (const remoteTx of remoteTransactions) {
    const outcome = await applyPulledTransaction(remoteTx);
    if (outcome !== 'skipped') {
      pulledTransactions += 1;
    }
  }

  const nextLastSyncAt = pickMaxIsoTimestamp(lastSyncCursor, [
    ...remoteDebtors.map((r) => r.server_updated_at),
    ...remoteTransactions.map((r) => r.server_updated_at),
  ]);

  await setAppSetting('last_sync_at', nextLastSyncAt);

  return {
    pushedDebtors: pendingDebtors.length,
    uploadedPhotos,
    pushedTransactions: pendingTransactions.length,
    pulledDebtors,
    pulledTransactions,
    lastSyncAt: nextLastSyncAt,
  };
}

let activeSyncPromise: Promise<SyncRunSummary | null> | null = null;

/**
 * Orchestrates sync against Supabase and updates Zustand UI state.
 * Safe to invoke concurrently; deduplicates overlapping sync calls.
 */
export async function syncNow(): Promise<SyncRunSummary | null> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  const store = useAppStore.getState();
  if (!store.syncEnabled || !store.businessId) {
    return null;
  }

  const businessId = store.businessId;

  activeSyncPromise = (async () => {
    store.setSyncStatus({ badgeState: 'syncing', error: null });
    try {
      const transport = createSupabaseSyncTransport();
      const summary = await runSyncPipeline(businessId, transport);
      const pendingCount = await countPendingSyncRecords();

      const latestStore = useAppStore.getState();
      latestStore.setLastSyncAt(summary.lastSyncAt);
      latestStore.setSyncStatus({
        badgeState: latestStore.syncEnabled
          ? pendingCount > 0
            ? 'pending'
            : 'synced'
          : 'local',
        pendingCount,
        error: null,
      });

      if (summary.pulledDebtors > 0 || summary.pulledTransactions > 0) {
        latestStore.bumpDataVersion();
      }

      return summary;
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Sync failed unexpectedly.';
      const pendingCount = await countPendingSyncRecords().catch(() => 0);
      useAppStore.getState().setSyncStatus({
        badgeState: 'error',
        pendingCount,
        error: message,
      });
      throw error;
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

/**
 * Non-blocking fire-and-forget sync trigger (startup, save, pull-to-refresh).
 */
export function triggerBackgroundSync(): void {
  const { syncEnabled, businessId } = useAppStore.getState();
  if (!syncEnabled || !businessId) {
    return;
  }
  void syncNow().catch(() => {
    // Error state is already stored in Zustand; never crash UI on offline background sync.
  });
}

/**
 * Downloads a remote evidence photo on demand via signed URL and caches it locally
 * under `evidence/<transaction_id>.jpg` if it is not yet stored on this device.
 */
export async function ensureTransactionPhotoLocalUri(
  transaction: Transaction,
): Promise<string | null> {
  if (transaction.photo_local_uri && localPhotoExists(transaction.photo_local_uri)) {
    return resolveLocalPhotoUri(transaction.photo_local_uri);
  }

  if (!transaction.photo_remote_path) {
    return null;
  }

  const client = getSupabaseClient();
  if (!client) {
    return null;
  }

  const transport = createSupabaseSyncTransport();
  const signedUrl = await transport.createSignedPhotoUrl(transaction.photo_remote_path);
  if (!signedUrl) {
    return null;
  }

  const evidenceDir = new Directory(Paths.document, EVIDENCE_FOLDER);
  if (!evidenceDir.exists) {
    evidenceDir.create({ intermediates: true, idempotent: true });
  }

  const fileName = `${transaction.id}.jpg`;
  const relativePath = `${EVIDENCE_FOLDER}/${fileName}`;
  const destFile = new File(evidenceDir, fileName);

  const downloaded = await File.downloadFileAsync(signedUrl, destFile, {
    idempotent: true,
  });

  const db = await getDatabase();
  await db.runAsync('UPDATE transactions SET photo_local_uri = ? WHERE id = ?;', [
    relativePath,
    transaction.id,
  ]);

  return downloaded.uri;
}
