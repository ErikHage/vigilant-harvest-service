import { Plot, PlotRow } from './types';

import { booleanToDbInt, dbIntToBoolean } from '@feral-auth/persistence-tools/database';
import { Columns, Row } from '../../database/row-writes';

const plots = {
  insert: {
    toRow: function(plot: Plot): Row {
      return {
        plot_id: plot.plotId,
        friendly_name: plot.friendlyName,
        length_in_inches: plot.lengthInInches,
        width_in_inches: plot.widthInInches,
        plot_type: plot.plotType,
        is_active: booleanToDbInt(plot.isActive),
      };
    },
  },

  update: {
    /** Every column but the id. */
    toColumns: function(plot: Plot): Columns {
      return Object.entries(plots.insert.toRow(plot)).filter(([ column, ]) => column !== 'plot_id');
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
