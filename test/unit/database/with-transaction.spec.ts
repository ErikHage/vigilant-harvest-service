import { beforeEach, describe, expect, it, vi } from 'vitest';

const { warn, getConnection, closeConnection, } = vi.hoisted(() => ({
  warn: vi.fn(),
  getConnection: vi.fn(),
  closeConnection: vi.fn(),
}));

vi.mock('../../../src/logging', () => ({
  getLogger: () => ({ warn, error: vi.fn(), info: vi.fn(), debug: vi.fn(), }),
}));
vi.mock('../../../src/database/mysql-connection', () => ({
  default: { getConnection, closeConnection, endPool: vi.fn(), },
}));

import db, { DEADLOCK_REASON, MAX_TRANSACTION_ATTEMPTS, retryDelayMs, Transaction } from '../../../src/database';
import { FeralError } from '../../../src/errors';
import { ValidationError } from '../../../src/errors/common';

/** An error as mysql2 raises it, with the server's error number. */
function mysqlDriverError(errno: number, message: string): Error {
  return Object.assign(new Error(message), { errno, });
}

const deadlock = () => mysqlDriverError(1213, 'Deadlock found when trying to get lock; try restarting transaction');
const duplicate = () => mysqlDriverError(1062, "Duplicate entry 'x' for key 'PRIMARY'");

/** A pooled connection that records what is done with it. */
function fakeConnection() {
  return {
    beginTransaction: vi.fn(() => Promise.resolve()),
    commit: vi.fn(() => Promise.resolve()),
    rollback: vi.fn(() => Promise.resolve()),
    query: vi.fn((): Promise<unknown> => Promise.resolve([ [], [], ])),
  };
}

type FakeConnection = ReturnType<typeof fakeConnection>;

let connections: FakeConnection[];

const insertPlacement = { sql: 'INSERT INTO map_plots\n    (plot_id) VALUES (?)', params: [ 'secret-plot-id', ], };

/** The work a map write does: one insert. */
const work = vi.fn(async (transaction: Transaction) => {
  await transaction.execQuery(insertPlacement);
  return 'written';
});

/** Makes every query on the next connection that is taken fail with `error`. */
function failNextAttempt(error: () => Error) {
  getConnection.mockImplementationOnce(() => {
    const connection = fakeConnection();
    connection.query.mockImplementation(() => Promise.reject(error()));
    connections.push(connection);
    return Promise.resolve(connection);
  });
}

async function caught(promise: Promise<unknown>): Promise<FeralError> {
  try {
    await promise;
  } catch (err) {
    return err as FeralError;
  }
  throw new Error('expected the transaction to fail, and it succeeded');
}

beforeEach(() => {
  vi.clearAllMocks();
  getConnection.mockReset();
  connections = [];
  getConnection.mockImplementation(() => {
    const connection = fakeConnection();
    connections.push(connection);
    return Promise.resolve(connection);
  });
});

describe('withTransaction, on a deadlock', () => {
  it('runs the work again in a new transaction, and commits it', async () => {
    failNextAttempt(deadlock);

    expect(await db.withTransaction(work)).toBe('written');

    expect(work).toHaveBeenCalledTimes(2);
    expect(connections).toHaveLength(2);
    expect(connections[0]!.rollback).toHaveBeenCalledTimes(1);
    expect(connections[0]!.commit).not.toHaveBeenCalled();
    expect(connections[1]!.beginTransaction).toHaveBeenCalledTimes(1);
    expect(connections[1]!.commit).toHaveBeenCalledTimes(1);
    expect(closeConnection).toHaveBeenCalledTimes(2);
  });

  it('retries a deadlock that the commit reports', async () => {
    getConnection.mockImplementationOnce(() => {
      const connection = fakeConnection();
      connection.commit.mockImplementation(() => Promise.reject(deadlock()));
      connections.push(connection);
      return connection;
    });

    expect(await db.withTransaction(work)).toBe('written');
    expect(work).toHaveBeenCalledTimes(2);
  });

  it(`stops after ${MAX_TRANSACTION_ATTEMPTS} attempts, with a 503 that says to try again`, async () => {
    for (let n = 1; n <= MAX_TRANSACTION_ATTEMPTS; n++) {
      failNextAttempt(deadlock);
    }

    const error = await caught(db.withTransaction(work));

    expect(work).toHaveBeenCalledTimes(MAX_TRANSACTION_ATTEMPTS);
    expect(error.status).toBe(503);
    expect(error.message).toBe(DEADLOCK_REASON);
    expect(connections.every(connection => connection.rollback.mock.calls.length === 1)).toBe(true);
  });

  it('keeps the 503 and its reason when a service wraps the error', async () => {
    for (let n = 1; n <= MAX_TRANSACTION_ATTEMPTS; n++) {
      failNextAttempt(deadlock);
    }

    const wrapped = new FeralError('Error creating map', await caught(db.withTransaction(work)));

    expect(wrapped.toResponse()).toEqual({ name: 'MysqlError', message: DEADLOCK_REASON, status: 503, });
  });

  it('logs a warning for each attempt it retries, with the SQL and not its params', async () => {
    failNextAttempt(deadlock);
    failNextAttempt(deadlock);

    await db.withTransaction(work);

    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenNthCalledWith(1, { attempt: 1, sql: 'INSERT INTO map_plots (plot_id) VALUES (?)', }, expect.any(String));
    expect(warn).toHaveBeenNthCalledWith(2, { attempt: 2, sql: 'INSERT INTO map_plots (plot_id) VALUES (?)', }, expect.any(String));
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-plot-id');
  });

  it('logs no warning for the last attempt, which the error handler logs', async () => {
    for (let n = 1; n <= MAX_TRANSACTION_ATTEMPTS; n++) {
      failNextAttempt(deadlock);
    }

    await caught(db.withTransaction(work));

    expect(warn).toHaveBeenCalledTimes(MAX_TRANSACTION_ATTEMPTS - 1);
  });
});

describe('withTransaction, on any other error', () => {
  it('does not retry a duplicate key, which stays a 409', async () => {
    failNextAttempt(duplicate);

    const error = await caught(db.withTransaction(work));

    expect(work).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(409);
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not retry a lock wait timeout, which stays a 500', async () => {
    failNextAttempt(() => mysqlDriverError(1205, 'Lock wait timeout exceeded; try restarting transaction'));

    const error = await caught(db.withTransaction(work));

    expect(work).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(500);
  });

  it('does not retry an error the work raises itself', async () => {
    const check = vi.fn(() => Promise.reject(new ValidationError('Plots "A" and "B" overlap')));

    const error = await caught(db.withTransaction(check));

    expect(check).toHaveBeenCalledTimes(1);
    expect(error.status).toBe(400);
    expect(connections[0]!.rollback).toHaveBeenCalledTimes(1);
  });
});

describe('execTransactionQuery', () => {
  const queries = [ 'first', 'second', 'third', ].map(sql => ({ sql, params: [], }));

  it('sends no query after one that fails, since a deadlock has ended the transaction', async () => {
    const connection = fakeConnection();
    connection.query
      .mockImplementationOnce(() => Promise.resolve([ [], [], ]))
      .mockImplementationOnce(() => Promise.reject(deadlock()));
    getConnection.mockResolvedValueOnce(connection);

    const error = await caught(db.execTransactionQuery(queries));

    expect(error.status).toBe(503);
    expect(connection.query).toHaveBeenCalledTimes(2);
    expect(connection.query).not.toHaveBeenCalledWith('third', []);
    expect(connection.rollback).toHaveBeenCalledTimes(1);
    expect(connection.commit).not.toHaveBeenCalled();
  });

  it('answers with each result, in the order of the queries', async () => {
    const connection = fakeConnection();
    queries.forEach(({ sql, }) => connection.query.mockImplementationOnce(() => Promise.resolve([ sql, [], ])));
    getConnection.mockResolvedValueOnce(connection);

    const results = await db.execTransactionQuery(queries);

    expect(results.map(([ result, ]) => result)).toEqual([ 'first', 'second', 'third', ]);
    expect(connection.commit).toHaveBeenCalledTimes(1);
  });
});

describe('retryDelayMs', () => {
  it.each([
    [ 1, 0, 25, ],
    [ 1, 0.999, 49.975, ],
    [ 2, 0, 50, ],
    [ 2, 0.999, 74.975, ],
  ])('after attempt %i, with a random %f, waits %f ms', (attempt, random, expected) => {
    expect(retryDelayMs(attempt, () => random)).toBeCloseTo(expected);
  });
});
