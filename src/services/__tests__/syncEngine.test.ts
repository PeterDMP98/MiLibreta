jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto') as { randomUUID: () => string };
  return {
    randomUUID: () => nodeCrypto.randomUUID(),
  };
});

jest.mock('expo-sqlite', () => ({}));

jest.mock('expo-file-system', () => ({
  Paths: { document: { uri: 'file:///mock-docs/' } },
  Directory: class MockDirectory {
    exists = true;
    uri = 'file:///mock-docs/evidence';
    create() {}
  },
  File: class MockFile {
    uri: string;
    exists = true;
    constructor(...parts: unknown[]) {
      const strs = parts.map((p) =>
        typeof p === 'string' ? p : ((p as { uri?: string })?.uri ?? ''),
      );
      this.uri = strs.join('/').replace(/\/+/g, '/').replace('file:/', 'file:///');
    }
  },
}));

import { createDebtor, getDebtorById } from '../../db/debtorRepo';
import { setupInMemoryDatabase, type InMemoryTestDb } from '../../db/__tests__/inMemorySqlite';
import { getSettingValue } from '../../db/sqlite';
import {
  createTransaction,
  getDebtorBalance,
  getTransactionById,
} from '../../db/transactionRepo';
import {
  runSyncPipeline,
  shouldApplyRemoteRecord,
  type RemoteDebtorRow,
  type RemoteSyncTransport,
  type RemoteTransactionRow,
} from '../syncEngine';

describe('syncEngine (Offline-First Push/Pull + LWW)', () => {
  let testDb: InMemoryTestDb;

  beforeEach(async () => {
    testDb = await setupInMemoryDatabase();
  });

  afterEach(() => {
    testDb.close();
  });

  it('evaluates Last-Write-Wins strictly in UTC', () => {
    expect(
      shouldApplyRemoteRecord('2026-12-07T10:00:00.000Z', '2026-12-07T10:05:00.000Z'),
    ).toBe(true);
    expect(
      shouldApplyRemoteRecord('2026-12-07T10:05:00.000Z', '2026-12-07T10:00:00.000Z'),
    ).toBe(false);
    expect(
      shouldApplyRemoteRecord('2026-12-07T10:00:00.000Z', '2026-12-07T10:00:00.000Z'),
    ).toBe(false);
  });

  it('adopts local records and executes Push Debtors -> Push Photos -> Push Transactions -> Pull in strict order', async () => {
    const businessId = 'biz-100';
    const callOrder: string[] = [];
    const uploadedPaths: string[] = [];

    // Local records created offline before activating sync (business_id = null)
    const localDebtor = await createDebtor({ name: 'Cliente Local' });
    const localTx = await createTransaction({
      debtor_id: localDebtor.id,
      type: 'debt',
      amount: 1500000,
      detail: 'Mercancía con foto',
      photo_local_uri: 'evidence/local-photo.jpg',
    });

    const remoteDebtor: RemoteDebtorRow = {
      id: 'remote-debtor-1',
      business_id: businessId,
      name: 'Cliente Otro Celular',
      nickname: 'Sucursal 2',
      phone: '3009998888',
      notes: null,
      created_at: '2026-12-07T08:00:00.000Z',
      updated_at: '2026-12-07T08:00:00.000Z',
      server_updated_at: '2026-12-07T12:00:00.000Z',
      deleted_at: null,
    };

    const remoteTx: RemoteTransactionRow = {
      id: 'remote-tx-1',
      debtor_id: remoteDebtor.id,
      business_id: businessId,
      type: 'debt',
      amount: 2500000,
      detail: 'Préstamo registrado offline',
      photo_remote_path: `${businessId}/remote-tx-1.jpg`,
      occurred_at: '2026-12-07T08:05:00.000Z',
      created_at: '2026-12-07T08:05:00.000Z',
      updated_at: '2026-12-07T08:05:00.000Z',
      server_updated_at: '2026-12-07T12:01:00.000Z',
      deleted_at: null,
    };

    const transport: RemoteSyncTransport = {
      async upsertDebtors(rows) {
        callOrder.push('push_debtors');
        expect(rows).toHaveLength(1);
        expect(rows[0]?.business_id).toBe(businessId);
      },
      async uploadEvidencePhoto(remotePath) {
        callOrder.push('push_photos');
        uploadedPaths.push(remotePath);
      },
      async upsertTransactions(rows) {
        callOrder.push('push_transactions');
        expect(rows).toHaveLength(1);
        expect(rows[0]?.photo_remote_path).toBe(`${businessId}/${localTx.id}.jpg`);
      },
      async pullDebtorsSince(bizId, cursor) {
        callOrder.push('pull_debtors');
        expect(bizId).toBe(businessId);
        expect(cursor).toBeNull();
        return [remoteDebtor];
      },
      async pullTransactionsSince(bizId, cursor) {
        callOrder.push('pull_transactions');
        expect(bizId).toBe(businessId);
        expect(cursor).toBeNull();
        return [remoteTx];
      },
      async createSignedPhotoUrl() {
        return null;
      },
    };

    const summary = await runSyncPipeline(businessId, transport);

    expect(callOrder).toEqual([
      'push_debtors',
      'push_photos',
      'push_transactions',
      'pull_debtors',
      'pull_transactions',
    ]);
    expect(uploadedPaths).toEqual([`${businessId}/${localTx.id}.jpg`]);
    expect(summary.pushedDebtors).toBe(1);
    expect(summary.uploadedPhotos).toBe(1);
    expect(summary.pushedTransactions).toBe(1);
    expect(summary.pulledDebtors).toBe(1);
    expect(summary.pulledTransactions).toBe(1);

    // Local records adopted and marked synced
    const syncedLocalDebtor = await getDebtorById(localDebtor.id);
    expect(syncedLocalDebtor?.business_id).toBe(businessId);
    expect(syncedLocalDebtor?.sync_status).toBe('synced');

    const syncedLocalTx = await getTransactionById(localTx.id);
    expect(syncedLocalTx?.photo_remote_path).toBe(`${businessId}/${localTx.id}.jpg`);
    expect(syncedLocalTx?.sync_status).toBe('synced');

    // Remote records applied cleanly and balance calculated
    expect(await getDebtorBalance(remoteDebtor.id)).toBe(2500000);
    // Cursor advanced to latest server_updated_at
    expect(await getSettingValue('last_sync_at')).toBe('2026-12-07T12:01:00.000Z');
  });

  it('resolves conflicts with Last-Write-Wins while pulling delayed offline records via server_updated_at', async () => {
    const businessId = 'biz-200';
    const debtor = await createDebtor({ name: 'Nombre Local Nuevo', business_id: businessId });

    // Force a known newer local updated_at
    await testDb.executor.runAsync(
      `UPDATE debtors SET updated_at = '2026-12-07T15:00:00.000Z', sync_status = 'synced' WHERE id = ?;`,
      [debtor.id],
    );

    const staleRemoteUpdate: RemoteDebtorRow = {
      id: debtor.id,
      business_id: businessId,
      name: 'Nombre Remoto Viejo',
      nickname: null,
      phone: null,
      notes: null,
      created_at: debtor.created_at,
      updated_at: '2026-12-07T14:00:00.000Z', // Older than local -> must be skipped
      server_updated_at: '2026-12-07T16:00:00.000Z',
      deleted_at: null,
    };

    const transport: RemoteSyncTransport = {
      async upsertDebtors() {},
      async uploadEvidencePhoto() {},
      async upsertTransactions() {},
      async pullDebtorsSince() {
        return [staleRemoteUpdate];
      },
      async pullTransactionsSince() {
        return [];
      },
      async createSignedPhotoUrl() {
        return null;
      },
    };

    const firstPull = await runSyncPipeline(businessId, transport);
    expect(firstPull.pulledDebtors).toBe(0);
    expect((await getDebtorById(debtor.id))?.name).toBe('Nombre Local Nuevo');

    // Now remote has a strictly newer updated_at -> remote must win
    const newerRemoteUpdate: RemoteDebtorRow = {
      ...staleRemoteUpdate,
      name: 'Nombre Remoto Ganador',
      updated_at: '2026-12-07T17:00:00.000Z',
      server_updated_at: '2026-12-07T17:00:05.000Z',
    };

    const secondPull = await runSyncPipeline(businessId, {
      ...transport,
      async pullDebtorsSince(_bizId, cursor) {
        expect(cursor).toBe('2026-12-07T16:00:00.000Z');
        return [newerRemoteUpdate];
      },
    });
    expect(secondPull.pulledDebtors).toBe(1);
    expect((await getDebtorById(debtor.id))?.name).toBe('Nombre Remoto Ganador');
  });
});
