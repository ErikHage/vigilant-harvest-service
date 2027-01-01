import { DatabaseError, DatabaseErrorKind } from '@feral-auth/persistence-tools/database';
import { describe, expect, it } from 'vitest';

import { DEADLOCK_REASON, MysqlError, TIMEOUT_REASON } from '../../../src/database';
import { FeralError } from '../../../src/errors';

function databaseError(kind: DatabaseErrorKind): DatabaseError {
  return new DatabaseError('Error performing query: why', {
    kind,
    sql: 'INSERT INTO things (name) VALUES (:name)',
    cause: new Error('what MySQL said'),
  });
}

describe('MysqlError', () => {
  it.each<[ DatabaseErrorKind, number ]>([
    [ 'duplicate', 409, ],
    [ 'still-referenced', 409, ],
    [ 'missing-reference', 400, ],
    [ 'deadlock', 503, ],
    [ 'timeout', 503, ],
    [ 'other', 500, ],
  ])('answers %s with a %i', (kind, status) => {
    expect(new MysqlError(databaseError(kind)).status).toBe(status);
  });

  it('tells a client to try again after a deadlock, even when a service wraps it', () => {
    const wrapped = new FeralError('Error creating thing', new MysqlError(databaseError('deadlock')));

    expect(wrapped.toResponse()).toEqual({ name: 'MysqlError', message: DEADLOCK_REASON, status: 503, });
  });

  it('tells a client that a change may have been saved after a timeout, even when a service wraps it', () => {
    const wrapped = new FeralError('Error creating thing', new MysqlError(databaseError('timeout')));

    expect(wrapped.toResponse()).toEqual({ name: 'MysqlError', message: TIMEOUT_REASON, status: 503, });
    expect(TIMEOUT_REASON).toBe('The database took too long to answer. A change may have been saved all the same.');
  });

  it('keeps the SQL and what MySQL said for the log', () => {
    const details = new MysqlError(databaseError('other')).toObject();

    expect(details.debugParams).toMatchObject({ sql: 'INSERT INTO things (name) VALUES (:name)', });
    expect(details.cause?.message).toBe('what MySQL said');
  });
});
