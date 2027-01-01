import { NewPlantingYear, PlantingYear, PlantingYearRow } from './types';
import { Row } from '../../database/row-writes';

const plantingYears = {
  insert: {
    toRow: function(plantingYear: NewPlantingYear): Row {
      return {
        planting_year: plantingYear.plantingYear,
        last_frost_date: plantingYear.lastFrostDate,
        target_planting_date: plantingYear.targetPlantingDate,
      };
    },
  },

  fromRow: function(row: PlantingYearRow): PlantingYear {
    return {
      plantingYear: row.planting_year,
      // DATE columns: YYYY-MM-DD, as they were sent
      lastFrostDate: row.last_frost_date,
      targetPlantingDate: row.target_planting_date,
    };
  },
};

export default {
  plantingYears,
}
