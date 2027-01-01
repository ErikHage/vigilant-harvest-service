import { HarvestSearchRequest } from './types';
import { QueryPayload } from '../../database/types';

const allHarvestFields: string =
  'h.harvest_id, h.planting_id, h.quantity, h.harvest_date, h.harvest_type_id, ht.harvest_type_name';

const harvestTypeJoin: string =
  `JOIN harvest_types ht
       ON ht.harvest_type_id = h.harvest_type_id`;

// A harvest inserted, or its quantity added to the one already on its planting, day and type: the
// uq_harvests_planting_date_type key folds them, however many saves arrive at once. The harvest
// folded into keeps its own id, year and date_created.
// date_created is the database's own for a new harvest, and an existing one's when it's written
// again. A harvest's day is harvest_date.
const insertOrAddHarvest: string =
  `INSERT INTO harvests (harvest_id, planting_id, planting_year, quantity, harvest_date, harvest_type_id, date_created)
   VALUES (:harvestId, :plantingId, :plantingYear, :quantity, :harvestDate, :harvestTypeId, COALESCE(:dateCreated, CURRENT_TIMESTAMP))
       ON DUPLICATE KEY
       UPDATE quantity = quantity + VALUES(quantity)`;

const getStoredHarvestById: string =
  `SELECT ${allHarvestFields}, h.planting_year, h.date_created
     FROM harvests h
     ${harvestTypeJoin}
    WHERE h.harvest_id = :harvestId`;

const getHarvestByPlantingIdDateAndType: string =
  `SELECT ${allHarvestFields}
     FROM harvests h
     ${harvestTypeJoin}
    WHERE h.planting_id = :plantingId
      AND h.harvest_date = :harvestDate
      AND h.harvest_type_id = :harvestTypeId`;

const getPlantingYearByPlantingId: string =
  `SELECT current_planting_year
     FROM plantings
    WHERE planting_id = :plantingId`;

const getDefaultHarvestTypeIdByPlantingId: string =
  `SELECT pl.default_harvest_type_id
     FROM plantings p
     JOIN plants pl
       ON p.plant_id = pl.plant_id
    WHERE p.planting_id = :plantingId`;

const getHarvestSummary: string =
  `SELECT h.planting_year, h.planting_id, h.harvest_type_id, ht.harvest_type_name, SUM(h.quantity) as quantity
     FROM harvests h
     ${harvestTypeJoin}
    WHERE h.planting_year = :plantingYear
    GROUP BY h.planting_year, h.planting_id, h.harvest_type_id, ht.harvest_type_name`;

function searchHarvests(request: HarvestSearchRequest): QueryPayload {
  const conditions: string[] = [ 'h.planting_year = :year', ];
  const params: Record<string, string | number | string[]> = { year: request.year, };

  if (request.plantIds !== undefined) {
    conditions.push('p.plant_id IN (:plantIds)');
    params.plantIds = request.plantIds;
  }
  if (request.plantingIds !== undefined) {
    conditions.push('h.planting_id IN (:plantingIds)');
    params.plantingIds = request.plantingIds;
  }
  if (request.from !== undefined) {
    conditions.push('h.harvest_date >= :from');
    params.from = request.from;
  }
  if (request.to !== undefined) {
    conditions.push('h.harvest_date <= :to');
    params.to = request.to;
  }

  const plantingJoin = request.plantIds === undefined
    ? ''
    : `JOIN plantings p
       ON p.planting_id = h.planting_id`;

  return {
    sql: `SELECT ${allHarvestFields}
     FROM harvests h
     ${harvestTypeJoin}
     ${plantingJoin}
    WHERE ${conditions.join('\n      AND ')}
   ORDER BY h.harvest_date DESC, h.date_created DESC`,
    params,
  };
}

const getHydratedHarvestsByYear: string =
  `SELECT h.harvest_id, h.planting_id, p.planting_name, pl.plant_id, pt.friendly_name as plot_name,
          pl.friendly_name AS plant_name, h.quantity, h.harvest_date,
          h.harvest_type_id, ht.harvest_type_name
     FROM harvests h
     JOIN plantings p
       ON h.planting_id = p.planting_id
     JOIN plants pl
       ON p.plant_id = pl.plant_id
     Join plots pt
       ON p.plot_id = pt.plot_id
     ${harvestTypeJoin}
    WHERE h.planting_year = :year
   ORDER BY h.harvest_date DESC, h.date_created DESC`;

const deleteById: string = 'DELETE FROM harvests WHERE harvest_id = :harvestId';

export default {
  insertOrAddHarvest,
  getStoredHarvestById,
  getHarvestByPlantingIdDateAndType,
  getPlantingYearByPlantingId,
  getDefaultHarvestTypeIdByPlantingId,
  getHarvestSummary,
  searchHarvests,
  getHydratedHarvestsByYear,
  deleteById,
}
