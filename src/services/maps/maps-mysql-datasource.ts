import { RowDataPacket } from 'mysql2';

import db, { RowNotFoundError, Transaction } from '../../database';
import {
  GardenMap,
  GardenMapWithPlots,
  MapCreateRequest,
  MapPlot,
  MapPlotRow,
  MapRow,
  MapUpdateRequest,
  Placement,
  PlacementRequest,
  PlacementRow,
  PlotPlacementRow
} from './types';

import queries from './queries';
import rowMapper from './row-mapper';

/**
 * Each read and write takes the executor it runs on: the pool (`db`) by default, or the
 * transaction a service opened, so a check and the write it guards see the same state.
 */

/** A plot a request names, with the map it is on now (null for none). */
export interface PlotToPlace {
  plotId: string,
  friendlyName: string,
  lengthInInches: number,
  widthInInches: number,
  mapId: string | null,
}

async function insertMap(executor: Transaction, mapId: string, createRequest: MapCreateRequest): Promise<void> {
  await executor.execQuery({ sql: queries.maps.insert, params: rowMapper.maps.insert.toParams(mapId, createRequest), });
}

/**
 * A map's own fields. With `forUpdate`, the map's row stays locked until the transaction ends.
 * An id nothing holds is a 404.
 */
async function getMap(executor: Transaction, mapId: string, { forUpdate = false, } = {}): Promise<GardenMap> {
  const sql = forUpdate ? queries.maps.getByIdForUpdate : queries.maps.getById;
  const results = await executor.execQuery<MapRow[]>({ sql, params: [ mapId, ], });

  if (results.length < 1) {
    throw new RowNotFoundError('Map not found', { mapId, });
  }

  return rowMapper.maps.fromRow(results[0]!);
}

async function listMaps(): Promise<GardenMap[]> {
  const results = await db.execQuery<MapRow[]>({ sql: queries.maps.list, params: [], });

  return results.map(rowMapper.maps.fromRow);
}

/** Every placement, by map name and then plot id. A plot on no map is not in it. */
async function listPlacements(): Promise<Placement[]> {
  const results = await db.execQuery<PlacementRow[]>({ sql: queries.mapPlots.listWithMapNames, params: [], });

  return results.map(rowMapper.placements.fromRow);
}

async function nameIsTaken(executor: Transaction, name: string): Promise<boolean> {
  return await executor.execCountQuery({ sql: queries.maps.countByName, params: [ name, ], }) > 0;
}

async function nameIsTakenByOtherMap(executor: Transaction, name: string, mapId: string): Promise<boolean> {
  return await executor.execCountQuery({ sql: queries.maps.countByNameOnOtherMap, params: [ name, mapId, ], }) > 0;
}

/** Writes only the fields the PATCH sent. The caller has already found the map. */
async function updateMapFields(executor: Transaction, updateRequest: MapUpdateRequest): Promise<void> {
  const columns = rowMapper.maps.update.toColumns(updateRequest);

  if (columns.length > 0) {
    await executor.execQuery({
      sql: queries.maps.buildUpdate(columns.map(([ column, ]) => column)),
      params: [ ...columns.map(([ , value, ]) => value), updateRequest.mapId, ],
    });
  }
}

/** With `forShare`, each placement and plot read stays locked against writes until the transaction ends. */
async function getMapPlots(executor: Transaction, mapId: string, { forShare = false, } = {}): Promise<MapPlot[]> {
  const sql = forShare ? queries.mapPlots.getByMapIdForShare : queries.mapPlots.getByMapId;
  const results = await executor.execQuery<MapPlotRow[]>({ sql, params: [ mapId, ], });

  return results.map(rowMapper.mapPlots.fromRow);
}

/** The map the plot is on, or null for none. */
async function getMapIdOfPlot(executor: Transaction, plotId: string): Promise<string | null> {
  const results = await executor.execQuery<Array<RowDataPacket & { map_id: string }>>({
    sql: queries.mapPlots.getMapIdByPlotId,
    params: [ plotId, ],
  });

  return results[0]?.map_id ?? null;
}

/** The plots with these ids, as found. An id that no plot has is left out of the result. */
async function getPlotsByIds(executor: Transaction, plotIds: string[]): Promise<PlotToPlace[]> {
  if (plotIds.length === 0) {
    return [];
  }

  const results = await executor.execQuery<PlotPlacementRow[]>({
    sql: queries.mapPlots.buildGetPlotsByIds(plotIds.length),
    params: plotIds,
  });

  return results.map(row => ({
    plotId: row.plot_id,
    friendlyName: row.friendly_name,
    lengthInInches: row.length_in_inches,
    widthInInches: row.width_in_inches,
    mapId: row.map_id,
  }));
}

/**
 * Deletes every placement on the map, then writes these. An empty list leaves the map with no plots.
 * The caller must hold the map's row (a new map's, or one read `forUpdate`), so no other map write
 * changes the placements between the read and the delete.
 */
async function replacePlacements(executor: Transaction, mapId: string, placements: PlacementRequest[]): Promise<void> {
  const current = await executor.execQuery<Array<RowDataPacket & { plot_id: string }>>({
    sql: queries.mapPlots.getPlotIdsByMapId,
    params: [ mapId, ],
  });

  if (current.length > 0) {
    await executor.execQuery({
      sql: queries.mapPlots.buildDeleteByPlotIds(current.length),
      params: current.map(row => row.plot_id),
    });
  }

  if (placements.length > 0) {
    await executor.execQuery({
      sql: queries.mapPlots.buildInsert(placements.length),
      params: rowMapper.mapPlots.insert.toParams(mapId, placements),
    });
  }
}

async function getMapWithPlots(mapId: string): Promise<GardenMapWithPlots> {
  const map = await getMap(db, mapId);
  const plots = await getMapPlots(db, mapId);

  return { ...map, plots, };
}

// its placements go with it, by ON DELETE CASCADE; an id nothing holds deletes nothing
async function deleteMapById(executor: Transaction, mapId: string): Promise<void> {
  await executor.execQuery({ sql: queries.maps.deleteById, params: [ mapId, ], });
}

export default {
  insertMap,
  getMap,
  listMaps,
  listPlacements,
  nameIsTaken,
  nameIsTakenByOtherMap,
  updateMapFields,
  getMapPlots,
  getMapIdOfPlot,
  getPlotsByIds,
  replacePlacements,
  getMapWithPlots,
  deleteMapById,
}
