const allMapFields = 'map_id, name, description, length_in_inches, width_in_inches';

/** `?, ?, ?` for a list of `count` values, for an IN (...). */
function placeholders(count: number): string {
  return Array.from({ length: count, }, () => '?').join(', ');
}

const maps = {
  // a name another map holds is a duplicate entry, which the database refuses
  insert: `
    INSERT INTO maps (map_id, name, description, length_in_inches, width_in_inches)
    VALUES (?,?,?,?,?)
  `,
  getById: `SELECT ${allMapFields} FROM maps WHERE map_id = ?`,
  // holds the map's row until the transaction ends, so two writes to one map's layout take turns
  getByIdForUpdate: `SELECT ${allMapFields} FROM maps WHERE map_id = ? FOR UPDATE`,
  list: `SELECT ${allMapFields} FROM maps ORDER BY name`,
  countByName: 'SELECT COUNT(*) AS count FROM maps WHERE name = ?',
  countByNameOnOtherMap: 'SELECT COUNT(*) AS count FROM maps WHERE name = ? AND map_id <> ?',

  /** Sets each of `columns`, in order, then takes the map's id. */
  buildUpdate: (columns: string[]): string =>
    `UPDATE maps
        SET ${columns.map(column => `${column} = ?`).join(', ')}
      WHERE map_id = ?`,

  // map_plots cascades on delete; the plots stay
  deleteById: 'DELETE FROM maps WHERE map_id = ?',
};

const getByMapId = `
    SELECT mp.plot_id, mp.map_id, p.friendly_name, p.plot_type, p.is_active,
           p.length_in_inches, p.width_in_inches, mp.x, mp.y, mp.rotated
      FROM map_plots mp
      JOIN plots p ON p.plot_id = mp.plot_id
     WHERE mp.map_id = ?
     ORDER BY p.friendly_name
`;

const mapPlots = {
  getByMapId,
  // the same, with a shared lock on each placement and plot read, held until the transaction ends
  getByMapIdForShare: `${getByMapId} LOCK IN SHARE MODE`,

  /**
   * Every placement, with its map's name, without a lock: the app reads it to say which plots are
   * taken, and a map write still refuses a plot that is on another map.
   */
  listWithMapNames: `
    SELECT mp.plot_id, mp.map_id, m.name AS map_name
      FROM map_plots mp
      JOIN maps m ON m.map_id = mp.map_id
     ORDER BY m.name, mp.plot_id
  `,

  getMapIdByPlotId: 'SELECT map_id FROM map_plots WHERE plot_id = ? LOCK IN SHARE MODE',

  /**
   * Each plot a request names, by its ids, with the map it is on now (NULL for none). The shared
   * lock keeps each plot's size as read until the transaction ends.
   *
   * The lock is on the plots rows only (`OF p`), and map_plots is read without a lock. A plot on
   * no map has no map_plots row, so a lock there would be a gap lock, and two map writes that
   * each hold one and then insert into that gap deadlock. A plot placed on two maps at once still
   * meets the map_plots primary key.
   */
  buildGetPlotsByIds: (count: number): string => `
    SELECT p.plot_id, p.friendly_name, p.length_in_inches, p.width_in_inches, mp.map_id
      FROM plots p
      LEFT JOIN map_plots mp ON mp.plot_id = p.plot_id
     WHERE p.plot_id IN (${placeholders(count)})
       FOR SHARE OF p
  `,

  /** One row per placement: plot_id, map_id, x, y, rotated. */
  buildInsert: (count: number): string => `
    INSERT INTO map_plots (plot_id, map_id, x, y, rotated)
    VALUES ${Array.from({ length: count, }, () => '(?,?,?,?,?)').join(', ')}
  `,

  // the plots on a map, without a lock: the caller holds the map's row, which every map write takes
  getPlotIdsByMapId: 'SELECT plot_id FROM map_plots WHERE map_id = ?',

  /**
   * Deletes placements by their primary key, which locks those rows only. A delete by map_id would
   * lock the gap in idx_map_plots_map_id, and a map write inserting into the same gap deadlocks.
   */
  buildDeleteByPlotIds: (count: number): string => `DELETE FROM map_plots WHERE plot_id IN (${placeholders(count)})`,
};

export default {
  maps,
  mapPlots,
}
