jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto') as { randomUUID: () => string };
  return {
    randomUUID: () => nodeCrypto.randomUUID(),
  };
});

jest.mock('expo-sqlite', () => ({}));

import {
  countPendingSyncRecords,
  createDebtor,
  getDebtorById,
  getGlobalBalanceSummary,
  listDebtors,
  softDeleteDebtor,
  updateDebtor,
} from '../debtorRepo';
import { getAppSettings, runMigrations, setAppSetting } from '../sqlite';
import {
  createTransaction,
  getDebtorBalance,
  getTransactionById,
  listTransactionsByDebtor,
  softDeleteTransaction,
  updateTransaction,
} from '../transactionRepo';
import { setupInMemoryDatabase, type InMemoryTestDb } from './inMemorySqlite';

describe('Offline-first SQLite ledger (debtors, transactions, balances)', () => {
  let testDb: InMemoryTestDb;

  beforeEach(async () => {
    testDb = await setupInMemoryDatabase();
  });

  afterEach(() => {
    testDb.close();
  });

  it('runs migrations idempotently and persists app_settings', async () => {
    await runMigrations(testDb.executor);

    const defaults = await getAppSettings('es');
    expect(defaults.language).toBe('es');
    expect(defaults.currency_code).toBe('COP');
    expect(defaults.sync_enabled).toBe(false);
    expect(defaults.default_country_code).toBe('57');

    await setAppSetting('language', 'en');
    await setAppSetting('currency_code', 'USD');
    await setAppSetting('sync_enabled', true);
    await setAppSetting('default_country_code', '1');

    const updated = await getAppSettings('es');
    expect(updated.language).toBe('en');
    expect(updated.currency_code).toBe('USD');
    expect(updated.sync_enabled).toBe(true);
    expect(updated.default_country_code).toBe('1');
  });

  it('calculates balances across debts, partial payments, and full settlement', async () => {
    const debtor = await createDebtor({
      name: 'Carlos Ramírez',
      nickname: 'Vecino esquina',
      phone: '300 123 4567',
    });

    expect(await getDebtorBalance(debtor.id)).toBe(0);

    // $15.000 COP (1500000 centésimas) + $5.000 COP (500000 centésimas) = $20.000 COP
    await createTransaction({
      debtor_id: debtor.id,
      type: 'debt',
      amount: 1500000,
      detail: '2 sacos de arroz',
      occurred_at: '2026-12-01T10:00:00.000Z',
    });
    await createTransaction({
      debtor_id: debtor.id,
      type: 'debt',
      amount: 500000,
      detail: 'Préstamo efectivo',
      occurred_at: '2026-12-02T10:00:00.000Z',
    });
    expect(await getDebtorBalance(debtor.id)).toBe(2000000);

    // Partial payment of $8.000 COP -> $12.000 remaining
    await createTransaction({
      debtor_id: debtor.id,
      type: 'payment',
      amount: 800000,
      detail: 'Abono efectivo',
      occurred_at: '2026-12-03T10:00:00.000Z',
    });
    expect(await getDebtorBalance(debtor.id)).toBe(1200000);

    // Full settlement payment of $12.000 COP -> $0
    await createTransaction({
      debtor_id: debtor.id,
      type: 'payment',
      amount: 1200000,
      detail: 'Pago total',
      occurred_at: '2026-12-04T10:00:00.000Z',
    });
    expect(await getDebtorBalance(debtor.id)).toBe(0);

    const history = await listTransactionsByDebtor(debtor.id);
    expect(history).toHaveLength(4);
    // Reverse chronological order by occurred_at
    expect(history[0]?.detail).toBe('Pago total');
    expect(history[3]?.detail).toBe('2 sacos de arroz');
  });

  it('supports overpayments (saldo a favor) and sums only positive balances in Total por cobrar', async () => {
    const ana = await createDebtor({ name: 'Ana Gómez' });
    const luis = await createDebtor({ name: 'Luis Pérez' });
    const maria = await createDebtor({ name: 'María Díaz' });

    // Ana owes $25.000 COP
    await createTransaction({
      debtor_id: ana.id,
      type: 'debt',
      amount: 2500000,
      detail: 'Mercancía',
    });

    // Luis owed $10.000 COP and paid $15.000 COP -> -$5.000 COP (saldo a favor)
    await createTransaction({
      debtor_id: luis.id,
      type: 'debt',
      amount: 1000000,
      detail: 'Préstamo',
    });
    await createTransaction({
      debtor_id: luis.id,
      type: 'payment',
      amount: 1500000,
      detail: 'Billete grande, queda a favor',
    });

    // María has $0
    expect(await getDebtorBalance(ana.id)).toBe(2500000);
    expect(await getDebtorBalance(luis.id)).toBe(-500000);
    expect(await getDebtorBalance(maria.id)).toBe(0);

    const summary = await getGlobalBalanceSummary();
    // Total receivable MUST be $25.000 COP (2500000), NOT $20.000 COP!
    expect(summary.totalReceivable).toBe(2500000);
    expect(summary.debtorsWithDebtCount).toBe(1);
    expect(summary.totalDebtorsCount).toBe(3);

    const withDebt = await listDebtors({ filter: 'with_debt' });
    expect(withDebt.map((d) => d.name)).toEqual(['Ana Gómez']);

    const settled = await listDebtors({ filter: 'settled' });
    expect(settled.map((d) => d.name).sort()).toEqual(['Luis Pérez', 'María Díaz']);
  });

  it('recalculates balances on transaction edit and soft delete without physical removal', async () => {
    const debtor = await createDebtor({ name: 'Pedro Torres' });
    const tx1 = await createTransaction({
      debtor_id: debtor.id,
      type: 'debt',
      amount: 1000000,
      detail: 'Descuadre turno tarde',
    });
    const tx2 = await createTransaction({
      debtor_id: debtor.id,
      type: 'debt',
      amount: 500000,
      detail: 'Mercancía',
    });

    expect(await getDebtorBalance(debtor.id)).toBe(1500000);

    // Edit tx1 amount from $10.000 to $12.000
    const edited = await updateTransaction(tx1.id, {
      amount: 1200000,
      detail: 'Descuadre corregido',
    });
    expect(edited.amount).toBe(1200000);
    expect(edited.sync_status).toBe('pending');
    expect(await getDebtorBalance(debtor.id)).toBe(1700000);

    // Soft delete tx2
    await softDeleteTransaction(tx2.id);
    expect(await getTransactionById(tx2.id)).toBeNull();
    expect(await getDebtorBalance(debtor.id)).toBe(1200000);

    // Verify physical row still exists with deleted_at set
    const rawRow = await testDb.executor.getFirstAsync<{ deleted_at: string | null }>(
      'SELECT deleted_at FROM transactions WHERE id = ?;',
      [tx2.id],
    );
    expect(rawRow?.deleted_at).not.toBeNull();
  });

  it('cascades soft delete from debtor to their transactions and excludes them from totals', async () => {
    const d1 = await createDebtor({ name: 'Deudor Uno' });
    const d2 = await createDebtor({ name: 'Deudor Dos' });

    const tx1 = await createTransaction({
      debtor_id: d1.id,
      type: 'debt',
      amount: 3000000,
      detail: 'Préstamo grande',
    });
    await createTransaction({
      debtor_id: d2.id,
      type: 'debt',
      amount: 1000000,
      detail: 'Mercancía',
    });

    expect((await getGlobalBalanceSummary()).totalReceivable).toBe(4000000);

    await softDeleteDebtor(d1.id);

    expect(await getDebtorById(d1.id)).toBeNull();
    expect(await listTransactionsByDebtor(d1.id)).toEqual([]);
    expect(await getDebtorBalance(d1.id)).toBe(0);

    const summary = await getGlobalBalanceSummary();
    expect(summary.totalReceivable).toBe(1000000);
    expect(summary.debtorsWithDebtCount).toBe(1);
    expect(summary.totalDebtorsCount).toBe(1);

    // Physical transaction row must have deleted_at and sync_status = 'pending'
    const cascadedTx = await testDb.executor.getFirstAsync<{
      deleted_at: string | null;
      sync_status: string;
    }>('SELECT deleted_at, sync_status FROM transactions WHERE id = ?;', [tx1.id]);
    expect(cascadedTx?.deleted_at).not.toBeNull();
    expect(cascadedTx?.sync_status).toBe('pending');
  });

  it('searches debtors by name, nickname, accents/diacritics, and normalized phone digits', async () => {
    const d1 = await createDebtor({
      name: 'Ángel Núñez',
      nickname: 'Panadería Sur',
      phone: '+57 310-555-8899',
    });
    await createDebtor({
      name: 'Sofía Ramírez',
      nickname: 'Ferretería',
      phone: '320 999 0000',
    });

    expect((await listDebtors({ search: 'panaderia' })).map((d) => d.id)).toEqual([d1.id]);
    expect((await listDebtors({ search: 'angel' })).map((d) => d.id)).toEqual([d1.id]);
    expect((await listDebtors({ search: 'nunez' })).map((d) => d.id)).toEqual([d1.id]);
    expect((await listDebtors({ search: '310555' })).map((d) => d.id)).toEqual([d1.id]);
    expect((await listDebtors({ search: 'sofia' }))[0]?.name).toBe('Sofía Ramírez');
    expect((await listDebtors({ search: 'ramirez' }))[0]?.name).toBe('Sofía Ramírez');

    await updateDebtor(d1.id, { nickname: 'Panadería Norte' });
    expect((await getDebtorById(d1.id))?.nickname).toBe('Panadería Norte');
    expect(await countPendingSyncRecords()).toBe(2);
  });

  it('enforces defensive financial validation on invalid inputs', async () => {
    const debtor = await createDebtor({ name: 'Valid Debtor' });

    await expect(createDebtor({ name: '   ' })).rejects.toThrow();
    await expect(
      createTransaction({
        debtor_id: debtor.id,
        type: 'debt',
        amount: 0,
        detail: 'Zero invalid',
      }),
    ).rejects.toThrow();
    await expect(
      createTransaction({
        debtor_id: debtor.id,
        type: 'debt',
        amount: 12.5,
        detail: 'Float invalid',
      }),
    ).rejects.toThrow();
    await expect(
      createTransaction({
        debtor_id: debtor.id,
        type: 'debt',
        amount: 1000,
        detail: '   ',
      }),
    ).rejects.toThrow();

    await softDeleteDebtor(debtor.id);
    await expect(
      createTransaction({
        debtor_id: debtor.id,
        type: 'debt',
        amount: 1000,
        detail: 'Deleted debtor invalid',
      }),
    ).rejects.toThrow();
  });
});
