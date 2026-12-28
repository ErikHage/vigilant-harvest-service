import {
  createDatabase,
  DatabaseError,
  DatabaseErrorKind,
  QueryPayload,
  QueryResult,
  Transaction
} from '@feral-auth/persistence-tools/database';

import { getConnectionSettings } from './config';
import { ensureError, FeralError } from '../errors';
import { getLogger } from '../logging';
import environment from '../util/environment';

export type { Transaction, } from '@feral-auth/persistence-tools/database';

/** What a client is told of a deadlock: nothing was written, and the same request may succeed. */
export const DEADLOCK_REASON = 'The database was busy. Try again.';

/** And of a timeout: MySQL may finish the change all the same, so it must not say to try again. */
export const TIMEOUT_REASON = 'The database took too long to answer. A change may have been saved all the same.';

const reasons: Partial<Record<DatabaseErrorKind, string>> = {
  deadlock: DEADLOCK_REASON,
  timeout: TIMEOUT_REASON,
};

const statuses: Record<DatabaseErrorKind, number> = {
  duplicate: 409,
  'still-referenced': 409,
  'missing-reference': 400,
  deadlock: 503,
  timeout: 503,
  other: 500,
};

export class MysqlError extends FeralError {
  readonly kind: DatabaseErrorKind;

  /** Logged once, by the error handler, with the driver's message as the cause. */
  constructor(error: DatabaseError) {
    super(reasons[error.kind] ?? error.message);
    this.name = 'MysqlError';
    this.kind = error.kind;
    this.status = statuses[error.kind];
    this.debugParams = { sql: error.sql, params: error.params, };
    this.cause = ensureError(error.cause);
  }
}

export class RowNotFoundError extends FeralError {
  constructor(message: string, debugParams?: object) {
    super(message);
    this.name = 'RowNotFoundError';
    this.status = 404;
    if (debugParams) {
      this.debugParams = debugParams;
    }
  }
}

/** Runs the queries in order, and answers with each one's result. */
export async function execAll<T extends QueryResult>(transaction: Transaction, queries: QueryPayload[]): Promise<T[]> {
  const results: T[] = [];
  for (const query of queries) {
    results.push(await transaction.execQuery<T>(query));
  }
  return results;
}

export default createDatabase({
  connection: getConnectionSettings(),
  logger: getLogger('database'),
  toError: error => new MysqlError(error),
  // They can hold anything a user sent, so they are logged in dev only
  includeParamsInErrors: environment.isDev(),
});
