import { describe, expect, it } from 'vitest';

import { insertInto, updateOf } from '../../../src/database/row-writes';

describe('insertInto', () => {
  it('names each value after its column', () => {
    expect(insertInto('plots', { plot_id: 'p1', friendly_name: 'North bed', plot_type: null, })).toEqual({
      sql: 'INSERT INTO plots (plot_id, friendly_name, plot_type) VALUES (:plot_id, :friendly_name, :plot_type)',
      params: { plot_id: 'p1', friendly_name: 'North bed', plot_type: null, },
    });
  });
});

describe('updateOf', () => {
  it('sets each column, on the row every part of the key names', () => {
    const { sql, params, } = updateOf('items', { schedule_id: 's1', entry_id: 'e1', }, [ [ 'notes', null, ], [ 'year_offset', 0, ], ]);

    expect(sql).toBe('UPDATE items SET notes = :notes, year_offset = :year_offset WHERE schedule_id = :schedule_id AND entry_id = :entry_id');
    expect(params).toEqual({ notes: null, year_offset: 0, schedule_id: 's1', entry_id: 'e1', });
  });
});
