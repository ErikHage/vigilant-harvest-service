const allPlotFields = 'plot_id, friendly_name, length_in_inches, width_in_inches, plot_type, is_active';

const plots = {
    countById: 'SELECT COUNT(*) AS count FROM plots WHERE plot_id = :plotId',
    countByFriendlyName: 'SELECT COUNT(*) AS count FROM plots WHERE friendly_name = :friendlyName',
    getById: `SELECT ${allPlotFields} FROM plots WHERE plot_id = :plotId`,
    getAll: `SELECT ${allPlotFields} FROM plots`,
    countPlantingsByPlotId: 'SELECT COUNT(*) AS count FROM plantings WHERE plot_id = :plotId',
    deleteById: 'DELETE FROM plots WHERE plot_id = :plotId',
};

export default {
  plots,
}
