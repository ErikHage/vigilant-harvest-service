import {
  GardenMap,
  MapCreateRequest,
  MapPlot,
  MapPlotRow,
  MapRow,
  MapUpdateRequest,
  NewPlacement,
  Placement,
  PlacementRequest,
  PlacementRow
} from './types';

import { booleanToDbInt, dbIntToBoolean } from '@feral-auth/persistence-tools/database';
import { Columns, ColumnValue, Row } from '../../database/row-writes';

/** The columns whose field was sent: undefined means left out, and keeps what is stored. */
function sentColumns(columns: Array<[ string, ColumnValue | undefined ]>): Columns {
  return columns.filter((column): column is [ string, ColumnValue ] => column[1] !== undefined);
}

const maps = {
  insert: {
    toRow: function(mapId: string, createRequest: MapCreateRequest): Row {
      return {
        map_id: mapId,
        planting_year: createRequest.plantingYear,
        name: createRequest.name,
        description: createRequest.description ?? null,
        length_in_inches: createRequest.lengthInInches,
        width_in_inches: createRequest.widthInInches,
      };
    },
  },

  update: {
    /** The columns a PATCH writes, each with its value: every field it sent. A null empties its column. */
    toColumns: function(updateRequest: MapUpdateRequest): Columns {
      return sentColumns([
        [ 'name', updateRequest.name, ],
        [ 'description', updateRequest.description, ],
        [ 'length_in_inches', updateRequest.lengthInInches, ],
        [ 'width_in_inches', updateRequest.widthInInches, ],
      ]);
    },
  },

  fromRow: function(row: MapRow): GardenMap {
    return {
      mapId: row.map_id,
      plantingYear: row.planting_year,
      name: row.name,
      description: row.description,
      lengthInInches: row.length_in_inches,
      widthInInches: row.width_in_inches,
    };
  },
};

const mapPlots = {
  insert: {
    /** Each placement's values, in the order of the insert's columns. */
    toRows: function(mapId: string, plantingYear: number, placements: NewPlacement[]): ColumnValue[][] {
      return placements.map(placement => [
        placement.plotId,
        mapId,
        plantingYear,
        placement.x,
        placement.y,
        booleanToDbInt(placement.rotated),
        placement.lengthInInches,
        placement.widthInInches,
      ]);
    },
  },

  updatePosition: {
    /** A kept placement's position. */
    toParams: function(plantingYear: number, placement: PlacementRequest): Record<string, ColumnValue> {
      return {
        x: placement.x,
        y: placement.y,
        rotated: booleanToDbInt(placement.rotated),
        plotId: placement.plotId,
        plantingYear,
      };
    },
  },

  fromRow: function(row: MapPlotRow): MapPlot {
    return {
      plotId: row.plot_id,
      friendlyName: row.friendly_name,
      plotType: row.plot_type,
      isActive: dbIntToBoolean(row.is_active),
      lengthInInches: row.length_in_inches,
      widthInInches: row.width_in_inches,
      x: row.x,
      y: row.y,
      rotated: dbIntToBoolean(row.rotated),
    };
  },
};

const placements = {
  fromRow: function(row: PlacementRow): Placement {
    return {
      plotId: row.plot_id,
      mapId: row.map_id,
      mapName: row.map_name,
    };
  },
};

export default {
  maps,
  mapPlots,
  placements,
}
