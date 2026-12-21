const allMapFields = 'map_id, planting_year, name, description, length_in_inches, width_in_inches';

/** `?, ?, ?` for a list of `count` values, for an IN (...). */
function placeholders(count: number): string {
  return Array.from({ length: count, }, () => '?').join(', ');
}

const maps = {
  // a name another map of the year holds is a duplicate entry, which the database refuses
  insert: `
    INSERT INTO maps (map_id, planting_year, name, description, length_in_inches, width_in_inches)
    VALUES (?,?,?,?,?,?)
  `,
  getById: `SELECT ${allMapFields} FROM maps WHERE map_id = ?`,
  // holds the map's row until the transaction ends, so two writes to one map's layout take turns
  getByIdForUpdate: `SELECT ${allMapFields} FROM maps WHERE map_id = ? FOR UPDATE`,
  listByYear: `SELECT ${allMapFields} FROM maps WHERE planting_year = ? ORDER BY name`,
  countByName: 'SELECT COUNT(*) AS count FROM maps WHERE planting_year = ? AND name = ?',
  countByNameOnOtherMap: 'SELECT COUNT(*) AS count FROM maps WHERE planting_year = ? AND name = ? AND map_id <> ?',
  countYear: 'SELECT COUNT(*) AS count FROM planting_years WHERE planting_year = ?',

  /** The ids, of those given, that are maps of the year: the year, then the ids. */
  buildGetIdsOfYear: (count: number): string =>
    `SELECT map_id FROM maps WHERE planting_year = ? AND map_id IN (${placeholders(count)})`,

  /** Sets each of `columns`, in order, then takes the map's id. */
  buildUpdate: (columns: string[]): string =>
    `UPDATE maps
        SET ${columns.map(column => `${column} = ?`).join(', ')}
      WHERE map_id = ?`,

  // map_plots cascades on delete; the plots stay
  deleteById: 'DELETE FROM maps WHERE map_id = ?',

  /** Copies a map into another year under a new id: the new id, the new year, then the map copied. */
  copyToYear: `
    INSERT INTO maps (map_id, planting_year, name, description, length_in_inches, width_in_inches)
    SELECT ?, ?, name, description, length_in_inches, width_in_inches
      FROM maps
     WHERE map_id = ?
  `,
};

const getByMapId = `
    SELECT mp.plot_id, mp.map_id, p.friendly_name, p.plot_type, p.is_active,
           mp.length_in_inches, mp.width_in_inches, mp.x, mp.y, mp.rotated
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
   * Every placement in the year, with its map's name, without a lock: the app reads it to say which
   * plots are taken, and a map write still refuses a plot that is on another map.
   */
  listWithMapNamesByYear: `
    SELECT mp.plot_id, mp.map_id, m.name AS map_name
      FROM map_plots mp
      JOIN maps m ON m.map_id = mp.map_id
     WHERE mp.planting_year = ?
     ORDER BY m.name, mp.plot_id
  `,

  /**
   * The map the plot is on in the year, locked for the plot upsert, which then writes the
   * placement's new size. A lookup by the primary key, so it locks that row only, or the gap
   * where it would be.
   */
  getMapIdByPlotIdForUpdate: 'SELECT map_id FROM map_plots WHERE plot_id = ? AND planting_year = ? FOR UPDATE',

  // a resized plot's new size, for its placement in one year: length, width, plot id, year
  updateSize: `
    UPDATE map_plots
       SET length_in_inches = ?, width_in_inches = ?
     WHERE plot_id = ? AND planting_year = ?
  `,

  /**
   * Each plot a request names, by its ids, with the map it is on in the year (NULL for none) and
   * the size it was placed at there. The year comes first, then the ids. The shared lock keeps
   * each plot's size as read until the transaction ends.
   *
   * The lock is on the plots rows only (`OF p`), and map_plots is read without a lock. A plot on
   * no map has no map_plots row, so a lock there would be a gap lock, and two map writes that
   * each hold one and then insert into that gap deadlock. A plot placed on two maps of a year at
   * once still meets the map_plots primary key.
   */
  buildGetPlotsByIds: (count: number): string => `
    SELECT p.plot_id, p.friendly_name, p.length_in_inches, p.width_in_inches, mp.map_id,
           mp.length_in_inches AS placed_length_in_inches, mp.width_in_inches AS placed_width_in_inches
      FROM plots p
      LEFT JOIN map_plots mp ON mp.plot_id = p.plot_id AND mp.planting_year = ?
     WHERE p.plot_id IN (${placeholders(count)})
       FOR SHARE OF p
  `,

  /** One row per placement: plot_id, map_id, planting_year, x, y, rotated, length, width. */
  buildInsert: (count: number): string => `
    INSERT INTO map_plots (plot_id, map_id, planting_year, x, y, rotated, length_in_inches, width_in_inches)
    VALUES ${Array.from({ length: count, }, () => '(?,?,?,?,?,?,?,?)').join(', ')}
  `,

  /**
   * A plot moved or turned on the map it is already on keeps the size it was placed at, so this
   * writes its position only: x, y, rotated, then the plot id and the year.
   */
  updatePosition: `
    UPDATE map_plots
       SET x = ?, y = ?, rotated = ?
     WHERE plot_id = ? AND planting_year = ?
  `,

  // the plots on a map, without a lock: the caller holds the map's row, which every map write takes
  getPlotIdsByMapId: 'SELECT plot_id FROM map_plots WHERE map_id = ?',

  /**
   * Deletes placements of a year by their primary key, which locks those rows only: the year,
   * then the plot ids. A delete by map_id would lock the gap in idx_map_plots_map_year, and a map
   * write inserting into the same gap deadlocks.
   */
  buildDeleteByPlotIds: (count: number): string =>
    `DELETE FROM map_plots WHERE planting_year = ? AND plot_id IN (${placeholders(count)})`,

  /** Copies a map's placements to its copy: the copy's id, the copy's year, then the map copied. */
  copyToMap: `
    INSERT INTO map_plots (plot_id, map_id, planting_year, x, y, rotated, length_in_inches, width_in_inches)
    SELECT plot_id, ?, ?, x, y, rotated, length_in_inches, width_in_inches
      FROM map_plots
     WHERE map_id = ?
  `,
};

const plantingYears = {
  // the latest year that exists: a resized plot's placement in it takes the new size
  getLatest: 'SELECT MAX(planting_year) AS latest_year FROM planting_years',
};

export default {
  maps,
  mapPlots,
  plantingYears,
}
