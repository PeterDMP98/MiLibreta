import {
  runMigrations,
  setDatabaseForTesting,
  type DatabaseExecutor,
  type DatabaseRunResult,
  type SQLiteBindValue,
} from '../sqlite';

interface NodeSqliteStatement {
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
}

interface NodeSqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeSqliteStatement;
  close(): void;
}

interface NodeSqliteModule {
  DatabaseSync: new (location: string) => NodeSqliteDatabase;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const nodeSqlite = require('node:sqlite') as NodeSqliteModule;

function normalizeParams(params?: SQLiteBindValue[]): unknown[] {
  if (!params) {
    return [];
  }
  return params.map((value) => (typeof value === 'boolean' ? (value ? 1 : 0) : value));
}

export interface InMemoryTestDb {
  executor: DatabaseExecutor;
  raw: NodeSqliteDatabase;
  close: () => void;
}

/**
 * Creates a real in-memory SQLite database via Node's built-in `node:sqlite`
 * and injects it as the active MiLibreta database for unit tests.
 */
export async function setupInMemoryDatabase(): Promise<InMemoryTestDb> {
  const raw = new nodeSqlite.DatabaseSync(':memory:');

  const executor: DatabaseExecutor = {
    async execAsync(source: string): Promise<void> {
      raw.exec(source);
    },
    async runAsync(source: string, params?: SQLiteBindValue[]): Promise<DatabaseRunResult> {
      const stmt = raw.prepare(source);
      const result = stmt.run(...normalizeParams(params));
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    async getFirstAsync<T>(source: string, params?: SQLiteBindValue[]): Promise<T | null> {
      const stmt = raw.prepare(source);
      const row = stmt.get(...normalizeParams(params));
      return row === undefined ? null : ({ ...(row as object) } as T);
    },
    async getAllAsync<T>(source: string, params?: SQLiteBindValue[]): Promise<T[]> {
      const stmt = raw.prepare(source);
      const rows = stmt.all(...normalizeParams(params));
      return rows.map((row) => ({ ...(row as object) }) as T);
    },
    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      raw.exec('BEGIN IMMEDIATE;');
      try {
        await task();
        raw.exec('COMMIT;');
      } catch (error: unknown) {
        raw.exec('ROLLBACK;');
        throw error;
      }
    },
  };

  setDatabaseForTesting(executor);
  await runMigrations(executor);

  return {
    executor,
    raw,
    close: () => {
      setDatabaseForTesting(null);
      raw.close();
    },
  };
}
