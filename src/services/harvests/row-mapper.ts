import {
  Harvest,
  HarvestRow,
  HarvestSummary,
  HarvestSummaryRow, HarvestUpsertInstruction, HydratedHarvest, HydratedHarvestRow,
  StoredHarvest,
  StoredHarvestRow
} from './types';
import { ColumnValue } from '../../database/row-writes';

function fromRow(row: HarvestRow): Harvest {
  return {
    harvestId: row.harvest_id,
    plantingId: row.planting_id,
    quantity: Number(row.quantity), // a DECIMAL, which mysql2 reads as a string
    harvestDate: row.harvest_date, // a DATE column: YYYY-MM-DD, as it was sent
    harvestTypeId: row.harvest_type_id,
    harvestType: row.harvest_type_name,
  }
}

function fromHydratedRow(row: HydratedHarvestRow): HydratedHarvest {
  return {
    harvestId: row.harvest_id,
    plantingId: row.planting_id,
    plantingName: row.planting_name,
    plantId: row.plant_id,
    plantName: row.plant_name,
    plotName: row.plot_name,
    quantity: Number(row.quantity), // a DECIMAL, which mysql2 reads as a string
    harvestDate: row.harvest_date, // a DATE column: YYYY-MM-DD, as it was sent
    harvestTypeId: row.harvest_type_id,
    harvestType: row.harvest_type_name,
  }
}

function fromStoredRow(row: StoredHarvestRow): StoredHarvest {
  return {
    ...fromRow(row),
    plantingYear: row.planting_year,
    dateCreated: row.date_created,
  };
}

const insert = {
  toParams: (harvest: HarvestUpsertInstruction): Record<string, ColumnValue> => ({
    harvestId: harvest.harvestId,
    plantingId: harvest.plantingId,
    plantingYear: harvest.plantingYear,
    quantity: harvest.quantity,
    harvestDate: harvest.harvestDate,
    harvestTypeId: harvest.harvestTypeId,
    dateCreated: harvest.dateCreated ?? null,
  }),
};

const summary = {
  fromRow: (row: HarvestSummaryRow): HarvestSummary => ({
    plantingYear: row.planting_year,
    plantingId: row.planting_id,
    quantity: Number(row.quantity), // SUM of a DECIMAL, which mysql2 reads as a string
    harvestTypeId: row.harvest_type_id,
    harvestType: row.harvest_type_name,
  }),
};

export default {
  insert,
  summary,
  fromRow,
  fromStoredRow,
  fromHydratedRow,
}
