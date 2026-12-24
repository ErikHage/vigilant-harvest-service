import { DatabaseError, DatabaseErrorKind } from '@feral-auth/persistence-tools/database';
import { describe, expect, it } from 'vitest';

import { DEADLOCK_REASON, MysqlError } from '../../../src/database';
import { FeralError } from '../../../src/errors';

function databaseError(kind: DatabaseErrorKind): DatabaseError {
  return new DatabaseError('Error performing query: why', {
    kind,
    sql: 'INSERT INTO things (name) VALUES (?)',
    cause: new Error('what MySQL said'),
  });
}

describe('MysqlError', () => {
  it.each<[ DatabaseErrorKind, number ]>([
    [ 'duplicate', 409, ],
    [ 'still-referenced', 409, ],
    [ 'missing-reference', 400, ],
    [ 'deadlock', 503, ],
    [ 'other', 500, ],
  ])('answers %s with a %i', (kind, status) => {
    expect(new MysqlError(databaseError(kind)).status).toBe(status);
  });

  it('tells a client to try again after a deadlock, even when a service wraps it', () => {
    const wrapped = new FeralError('Error creating thing', new MysqlError(databaseError('deadlock')));

    expect(wrapped.toResponse()).toEqual({ name: 'MysqlError', message: DEADLOCK_REASON, status: 503, });
  });

  it('keeps the SQL and what MySQL said for the log', () => {
    const details = new MysqlError(databaseError('other')).toObject();

    expect(details.debugParams).toMatchObject({ sql: 'INSERT INTO things (name) VALUES (?)', });
    expect(details.cause?.message).toBe('what MySQL said');
  });
});
