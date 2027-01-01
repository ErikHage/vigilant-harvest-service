import { QueryPayload } from './types';

export type ColumnValue = string | number | null;

/** A new row: each of its columns, with its value. */
export type Row = Record<string, ColumnValue>;

/** Each column written, with its value. */
export type Columns = Array<[ string, ColumnValue ]>;

// Each value is named after its column. Every table and column name given to these comes from the
// code, and none from a request.

export function insertInto(table: string, row: Row): QueryPayload {
  const columns = Object.keys(row);

  return {
    sql: `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(column => `:${column}`).join(', ')})`,
    params: row,
  };
}

/** Sets `columns` on the row that `key` names. No column can be in both. */
export function updateOf(table: string, key: Row, columns: Columns): QueryPayload {
  const assign = (column: string): string => `${column} = :${column}`;

  return {
    sql: `UPDATE ${table} SET ${columns.map(([ column, ]) => assign(column)).join(', ')} WHERE ${Object.keys(key).map(assign).join(' AND ')}`,
    params: { ...Object.fromEntries(columns), ...key, },
  };
}
