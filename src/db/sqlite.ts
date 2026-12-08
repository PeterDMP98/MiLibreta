import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';

import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type CurrencyCode,
  type SupportedLanguage,
} from '../types/models';

export type SQLiteBindValue = string | number | null | boolean | Uint8Array;

export interface DatabaseRunResult {
  changes: number;
  lastInsertRowId: number;
}

export interface DatabaseExecutor {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params?: SQLiteBindValue[]): Promise<DatabaseRunResult>;
  getFirstAsync<T>(source: string, params?: SQLiteBindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params?: SQLiteBindValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

const DATABASE_NAME = 'milibreta.db';
const CURRENT_SCHEMA_VERSION = 1;

let dbInstance: DatabaseExecutor | null = null;
let initPromise: Promise<DatabaseExecutor> | null = null;

export function generateUuid(): string {
  return Crypto.randomUUID();
}

export function nowIsoUtc(): string {
  return new Date().toISOString();
}

/**
 * Allows injecting an in-memory SQLite executor in unit tests.
 */
export function setDatabaseForTesting(db: DatabaseExecutor | null): void {
  dbInstance = db;
  initPromise = null;
}

export async function runMigrations(db: DatabaseExecutor): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');

  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  const currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS debtors (
          id TEXT PRIMARY KEY NOT NULL,
          business_id TEXT,
          name TEXT NOT NULL,
          nickname TEXT,
          phone TEXT,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          sync_status TEXT NOT NULL DEFAULT 'pending'
            CHECK (sync_status IN ('pending', 'synced', 'error'))
        );

        CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY NOT NULL,
          debtor_id TEXT NOT NULL,
          business_id TEXT,
          type TEXT NOT NULL CHECK (type IN ('debt', 'payment')),
          amount INTEGER NOT NULL CHECK (amount > 0),
          detail TEXT NOT NULL,
          photo_local_uri TEXT,
          photo_remote_path TEXT,
          occurred_at TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT,
          sync_status TEXT NOT NULL DEFAULT 'pending'
            CHECK (sync_status IN ('pending', 'synced', 'error')),
          FOREIGN KEY (debtor_id) REFERENCES debtors(id)
        );

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_debtors_deleted_at
          ON debtors(deleted_at);

        CREATE INDEX IF NOT EXISTS idx_debtors_sync_status
          ON debtors(sync_status);

        CREATE INDEX IF NOT EXISTS idx_transactions_debtor_active
          ON transactions(debtor_id, deleted_at, occurred_at DESC);

        CREATE INDEX IF NOT EXISTS idx_transactions_deleted_at
          ON transactions(deleted_at);

        CREATE INDEX IF NOT EXISTS idx_transactions_sync_status
          ON transactions(sync_status);
      `);

      await db.execAsync(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
    });
  }
}

export async function initDatabase(): Promise<DatabaseExecutor> {
  if (dbInstance) {
    return dbInstance;
  }

  if (!initPromise) {
    initPromise = (async () => {
      const nativeDb = await SQLite.openDatabaseAsync(DATABASE_NAME);
      await nativeDb.execAsync('PRAGMA journal_mode = WAL;');
      const executor: DatabaseExecutor = {
        execAsync: (source) => nativeDb.execAsync(source),
        runAsync: (source, params = []) => nativeDb.runAsync(source, params),
        getFirstAsync: <T>(source: string, params: SQLiteBindValue[] = []) =>
          nativeDb.getFirstAsync<T>(source, params),
        getAllAsync: <T>(source: string, params: SQLiteBindValue[] = []) =>
          nativeDb.getAllAsync<T>(source, params),
        withTransactionAsync: (task) => nativeDb.withTransactionAsync(task),
      };
      await runMigrations(executor);
      dbInstance = executor;
      return executor;
    })().catch((error: unknown) => {
      initPromise = null;
      throw error;
    });
  }

  return initPromise;
}

export async function getDatabase(): Promise<DatabaseExecutor> {
  return initDatabase();
}

export async function getSettingValue(key: string): Promise<string | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?;',
    [key],
  );
  return row?.value ?? null;
}

export async function setSettingValue(key: string, value: string | null): Promise<void> {
  const db = await getDatabase();
  if (value === null) {
    await db.runAsync('DELETE FROM app_settings WHERE key = ?;', [key]);
    return;
  }
  await db.runAsync(
    `INSERT INTO app_settings (key, value)
     VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [key, value],
  );
}

const VALID_CURRENCIES: ReadonlySet<string> = new Set(['COP', 'USD', 'MXN', 'EUR', 'PEN']);

function parseLanguage(raw: string | undefined, fallback: SupportedLanguage): SupportedLanguage {
  if (raw === 'es' || raw === 'en') {
    return raw;
  }
  return fallback;
}

function parseCurrency(raw: string | undefined): CurrencyCode {
  if (raw && VALID_CURRENCIES.has(raw)) {
    return raw as CurrencyCode;
  }
  return DEFAULT_APP_SETTINGS.currency_code;
}

export async function getAppSettings(
  fallbackLanguage: SupportedLanguage = DEFAULT_APP_SETTINGS.language,
): Promise<AppSettings> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM app_settings;',
  );
  const map = new Map<string, string>();
  for (const row of rows) {
    map.set(row.key, row.value);
  }

  return {
    sync_enabled: map.get('sync_enabled') === 'true',
    last_sync_at: map.get('last_sync_at') ?? null,
    language: parseLanguage(map.get('language'), fallbackLanguage),
    currency_code: parseCurrency(map.get('currency_code')),
    default_country_code:
      map.get('default_country_code') ?? DEFAULT_APP_SETTINGS.default_country_code,
    pin_enabled: map.get('pin_enabled') === 'true',
    biometrics_enabled: map.get('biometrics_enabled') === 'true',
  };
}

export async function setAppSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K],
): Promise<void> {
  if (value === null) {
    await setSettingValue(key, null);
    return;
  }
  await setSettingValue(key, String(value));
}
