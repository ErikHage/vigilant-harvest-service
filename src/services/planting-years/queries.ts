const allPlantingYearFields: string = 'planting_year, last_frost_date, target_planting_date';

const plantingYears = {
  getAll: `SELECT ${allPlantingYearFields} FROM planting_years`,

  getByYear: `SELECT ${allPlantingYearFields} FROM planting_years WHERE planting_year = :year`,

  getUsage: `
    SELECT (SELECT COUNT(*) FROM plantings WHERE current_planting_year = :year) AS plantings,
           (SELECT COUNT(*) FROM planting_planting_years WHERE planting_year = :year) AS planting_mappings,
           (SELECT COUNT(*) FROM harvests WHERE planting_year = :year) AS harvests,
           (SELECT COUNT(*) FROM garden_journal WHERE planting_year = :year) AS journal_entries,
           (SELECT COUNT(*) FROM garden_activity_log WHERE planting_year = :year) AS activity_log_entries,
           (SELECT COUNT(*) FROM maps WHERE planting_year = :year) AS maps`,

  deleteByYear: 'DELETE FROM planting_years WHERE planting_year = :year',
};

export default {
  plantingYears,
}
