/**
 * The only file that knows which database this is. It uses Node's built-in SQLite, which is
 * synchronous, so a query never interleaves with other work.
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { MIGRATIONS } from './migrations';

export type Value = SQLInputValue;

export class Database {
  private readonly db: DatabaseSync;
  private readonly statements = new Map<string, StatementSync>();

  /** `path` may be ':memory:'. Brings the schema up to date. */
  constructor(path: string, migrations: readonly string[] = MIGRATIONS) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
    this.migrate(migrations);
  }

  private migrate(migrations: readonly string[]): void {
    const version = this.get<{ user_version: number }>('PRAGMA user_version')!.user_version;
    if (version > migrations.length)
      throw new Error(`The database is at version ${version}, newer than this server (${migrations.length}).`);
    for (let v = version; v < migrations.length; v++)
      this.transaction(() => this.db.exec(`${migrations[v]!}; PRAGMA user_version = ${v + 1};`));
  }

  private statement(sql: string): StatementSync {
    let statement = this.statements.get(sql);
    if (!statement) this.statements.set(sql, (statement = this.db.prepare(sql)));
    return statement;
  }

  run(sql: string, ...values: Value[]): { insertId: number } {
    return { insertId: Number(this.statement(sql).run(...values).lastInsertRowid) };
  }

  get<Row>(sql: string, ...values: Value[]): Row | undefined {
    return this.statement(sql).get(...values) as Row | undefined;
  }

  all<Row>(sql: string, ...values: Value[]): Row[] {
    return this.statement(sql).all(...values) as Row[];
  }

  /** All of `work` happens or none of it. Not nestable. */
  transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  close(): void {
    this.statements.clear();
    this.db.close();
  }
}
