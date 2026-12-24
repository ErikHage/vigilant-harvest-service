import { Plot, PlotRow } from './types';

import { booleanToDbInt, dbIntToBoolean } from '@feral-auth/persistence-tools/database';

const plots = {
  insert: {
    toParams: function(plot: Plot): Array<string | number> {
      return [
        plot.plotId,
        plot.friendlyName,
        plot.lengthInInches,
        plot.widthInInches,
        plot.plotType,
        booleanToDbInt(plot.isActive),
      ];
    },
  },

  update: {
    toParams: function(plot: Plot): Array<string | number> {
      const [ plotId, ...columns ] = plots.insert.toParams(plot);

      return [ ...columns, plotId!, ];
    },
  },

  fromRow: function(row: PlotRow): Plot {
    return {
      plotId: row.plot_id,
      friendlyName: row.friendly_name,
      lengthInInches: row.length_in_inches,
      widthInInches: row.width_in_inches,
      plotType: row.plot_type,
      isActive: dbIntToBoolean(row.is_active), // a TINYINT
    }
  },
};

export default {
  plots,
}
