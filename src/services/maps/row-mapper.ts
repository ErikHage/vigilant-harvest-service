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

import mysqlUtils from '../../database/mysql-utils';

type ColumnValue = string | number | null;

/** The columns whose field was sent: undefined means left out, and keeps what is stored. */
function sentColumns(columns: Array<[ string, ColumnValue | undefined ]>): Array<[ string, ColumnValue ]> {
  return columns.filter((column): column is [ string, ColumnValue ] => column[1] !== undefined);
}

const maps = {
  insert: {
    toParams: function(mapId: string, createRequest: MapCreateRequest): ColumnValue[] {
      return [
        mapId,
        createRequest.plantingYear,
        createRequest.name,
        createRequest.description ?? null,
        createRequest.lengthInInches,
        createRequest.widthInInches,
      ];
    },
  },

  update: {
    /** The columns a PATCH writes, each with its value: every field it sent. A null empties its column. */
    toColumns: function(updateRequest: MapUpdateRequest): Array<[ string, ColumnValue ]> {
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
    /** Every placement's values, in the order buildInsert's rows take them. */
    toParams: function(mapId: string, plantingYear: number, placements: NewPlacement[]): ColumnValue[] {
      return placements.flatMap(placement => [
        placement.plotId,
        mapId,
        plantingYear,
        placement.x,
        placement.y,
        mysqlUtils.booleanToDbInt(placement.rotated),
        placement.lengthInInches,
        placement.widthInInches,
      ]);
    },
  },

  updatePosition: {
    /** A kept placement's position, in the order updatePosition takes it: x, y, rotated, plot id, year. */
    toParams: function(plantingYear: number, placement: PlacementRequest): ColumnValue[] {
      return [
        placement.x,
        placement.y,
        mysqlUtils.booleanToDbInt(placement.rotated),
        placement.plotId,
        plantingYear,
      ];
    },
  },

  fromRow: function(row: MapPlotRow): MapPlot {
    return {
      plotId: row.plot_id,
      friendlyName: row.friendly_name,
      plotType: row.plot_type,
      isActive: mysqlUtils.dbIntToBoolean(row.is_active),
      lengthInInches: row.length_in_inches,
      widthInInches: row.width_in_inches,
      x: row.x,
      y: row.y,
      rotated: mysqlUtils.dbIntToBoolean(row.rotated),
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
