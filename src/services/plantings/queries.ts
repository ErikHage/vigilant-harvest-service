const allPlantingFields: string =
  `p.planting_id,
p.plot_id,
p.plant_id,
p.current_planting_year,
p.planting_name,
p.seed_source,
p.lot_number,
p.target_planting_date,
p.lead_time_weeks,
p.sow_date,
p.sow_type,
p.number_sown,
p.transplant_date,
p.number_transplanted,
p.current_status,
p.notes,
p.date_created,
p.date_modified
`;

const allPlantingHistoryFields: string =
  `planting_history_id,
planting_id,
planting_status,
comment,
date_created,
date_modified
`;

const plantings = {
  clone: `
    INSERT INTO plantings (planting_id,
                           plot_id,
                           plant_id,
                           target_planting_date,
                           lead_time_weeks,
                           sow_date,
                           sow_type,
                           number_sown,
                           transplant_date,
                           current_status,
                           number_transplanted,
                           current_planting_year,
                           planting_name,
                           seed_source,
                           lot_number,
                           notes)
    SELECT :newId,
           plot_id,
           plant_id,
           target_planting_date,
           lead_time_weeks,
           sow_date,
           sow_type,
           number_sown,
           transplant_date,
           current_status,
           number_transplanted,
           current_planting_year,
           :name,
           seed_source,
           lot_number,
           notes
    FROM plantings
    WHERE planting_id = :sourcePlantingId
  `,

  getById: `SELECT ${allPlantingFields}
            FROM plantings p
            WHERE planting_id = :plantingId`,

  // in id order, so two bulk actions lock the plantings they share in the same order
  getByIdsForUpdate: `
    SELECT planting_id, planting_name, current_status, number_sown, current_planting_year, target_planting_date,
           (SELECT y.target_planting_date
              FROM planting_years y
             WHERE y.planting_year = current_planting_year) AS year_target_planting_date
      FROM plantings
     WHERE planting_id IN (:plantingIds)
     ORDER BY planting_id
       FOR UPDATE`,

  // by name, then id for two of one name, so the list is in the same order every time
  getByYear: `SELECT ${allPlantingFields}
              FROM plantings p
              JOIN planting_planting_years ppy
                ON ppy.planting_id = p.planting_id
              WHERE ppy.planting_year = :plantingYear
              ORDER BY p.planting_name, p.planting_id`,

  // of the listed plantings, the ones that may be carried forward from a year:
  // planted, and in that year
  getCarryForwardable: `
    SELECT p.planting_id
      FROM plantings p
      JOIN planting_planting_years ppy
        ON ppy.planting_id = p.planting_id
     WHERE ppy.planting_year = :plantingYear
       AND p.current_status = 'planted'
       AND p.planting_id IN (:plantingIds)`,

  getAll: `SELECT ${allPlantingFields}
           FROM plantings p`,

  getStatusBreakdowns: `SELECT current_planting_year AS planting_year,
                               current_status AS planting_status,
                               count(*) AS status_count
                          FROM plantings
                         GROUP BY current_planting_year, current_status`,

  getPlanningPlantings: `SELECT p.planting_id,
                                p.planting_name,
                                pl.plant_id,
                                pl.friendly_name as plant_name,
                                pl.tags AS plant_tags,
                                p.current_status,
                                p.target_planting_date,
                                p.lead_time_weeks,
                                p.number_sown,
                                p.sow_date
                           FROM plantings p
                           JOIN plants pl
                             ON pl.plant_id = p.plant_id
                          WHERE p.current_planting_year = :year
                            AND p.current_status = :status`,

  countHarvestsByPlantingId: 'SELECT COUNT(*) AS count FROM harvests WHERE planting_id = :plantingId',

  countPlotsById: 'SELECT COUNT(*) AS count FROM plots WHERE plot_id = :plotId',

  deleteById: 'DELETE FROM plantings WHERE planting_id = :plantingId',
};

const yearMapping = {
  insert: 'INSERT INTO planting_planting_years (planting_id, planting_year) ' +
    'VALUES (:plantingId, :plantingYear)',

  // carrying a planting into a year makes it the planting's current one: a
  // new harvest is filed under it, and the year's counts go by it
  setCurrentYear: 'UPDATE plantings SET current_planting_year = :plantingYear WHERE planting_id = :plantingId',

  clone: `
    INSERT INTO planting_planting_years (planting_id, planting_year)
    SELECT :newId,
           planting_year
    FROM planting_planting_years
    WHERE planting_id = :sourcePlantingId`,

  getById: `
    SELECT planting_id, planting_year
      FROM planting_planting_years
     WHERE planting_id = :plantingId
     ORDER BY planting_year`,

  // for a list: every listed planting's years at once, in the order a single read gives them
  getByPlantingIds: `
    SELECT planting_id, planting_year
      FROM planting_planting_years
     WHERE planting_id IN (:plantingIds)
     ORDER BY planting_year`,
};

const plantingStatusHistory = {
  clone: `
    INSERT INTO planting_status_history (planting_id,
                                         planting_status,
                                         comment)
    SELECT :newId,
           planting_status,
           comment
    FROM planting_status_history
    WHERE planting_id = :sourcePlantingId
  `,

  getByPlantingId: `SELECT ${allPlantingHistoryFields}
                    FROM planting_status_history
                    WHERE planting_id = :plantingId
                    ORDER BY planting_history_id`,

  // for a list: every listed planting's history at once, in the order a single read gives it
  getByPlantingIds: `SELECT ${allPlantingHistoryFields}
                     FROM planting_status_history
                     WHERE planting_id IN (:plantingIds)
                     ORDER BY planting_history_id`,
};

export default {
  plantings,
  yearMapping,
  plantingStatusHistory,
}
