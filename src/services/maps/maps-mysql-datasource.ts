import { RowDataPacket } from '@feral-auth/persistence-tools/database';

import db, { RowNotFoundError, Transaction } from '../../database';
import {
  GardenMap,
  GardenMapWithPlots,
  MapCreateRequest,
  MapPlot,
  MapPlotRow,
  MapRow,
  MapUpdateRequest,
  NewPlacement,
  Placement,
  PlacementRow,
  PlotPlacementRow
} from './types';

import queries from './queries';
import rowMapper from './row-mapper';

/**
 * Each read and write takes the executor it runs on: the pool (`db`) by default, or the
 * transaction a service opened, so a check and the write it guards see the same state.
 */

/**
 * A plot a request names: its own size, and the map it is on in the year (null for none), with
 * the size it was placed at there (null when it is on no map).
 */
export interface PlotToPlace {
  plotId: string,
  friendlyName: string,
  lengthInInches: number,
  widthInInches: number,
  mapId: string | null,
  placedLengthInInches: number | null,
  placedWidthInInches: number | null,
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

/** The year's maps, by name. A year with none, or no such year, has an empty list. */
async function listMaps(plantingYear: number): Promise<GardenMap[]> {
  const results = await db.execQuery<MapRow[]>({ sql: queries.maps.listByYear, params: [ plantingYear, ], });

  return results.map(rowMapper.maps.fromRow);
}

/** Every placement in the year, by map name and then plot id. A plot on no map is not in it. */
async function listPlacements(plantingYear: number): Promise<Placement[]> {
  const results = await db.execQuery<PlacementRow[]>({
    sql: queries.mapPlots.listWithMapNamesByYear,
    params: [ plantingYear, ],
  });

  return results.map(rowMapper.placements.fromRow);
}

async function yearExists(executor: Transaction, plantingYear: number): Promise<boolean> {
  return await executor.execCountQuery({ sql: queries.maps.countYear, params: [ plantingYear, ], }) > 0;
}

/** The latest planting year, or null when there is none. */
async function getLatestYear(executor: Transaction): Promise<number | null> {
  const results = await executor.execQuery<Array<RowDataPacket & { latest_year: number | null }>>({
    sql: queries.plantingYears.getLatest,
    params: [],
  });

  return results[0]?.latest_year ?? null;
}

/** The ids, of those given, that are maps of the year. */
async function getMapIdsOfYear(plantingYear: number, mapIds: string[]): Promise<string[]> {
  if (mapIds.length === 0) {
    return [];
  }

  const results = await db.execQuery<Array<RowDataPacket & { map_id: string }>>({
    sql: queries.maps.buildGetIdsOfYear(mapIds.length),
    params: [ plantingYear, ...mapIds, ],
  });

  return results.map(row => row.map_id);
}

async function nameIsTaken(executor: Transaction, plantingYear: number, name: string): Promise<boolean> {
  return await executor.execCountQuery({ sql: queries.maps.countByName, params: [ plantingYear, name, ], }) > 0;
}

async function nameIsTakenByOtherMap(executor: Transaction, plantingYear: number, name: string, mapId: string): Promise<boolean> {
  return await executor.execCountQuery({
    sql: queries.maps.countByNameOnOtherMap,
    params: [ plantingYear, name, mapId, ],
  }) > 0;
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

/** The map the plot is on in the year, or null for none, locked until the transaction ends. */
async function getMapIdOfPlotForUpdate(executor: Transaction, plotId: string, plantingYear: number): Promise<string | null> {
  const results = await executor.execQuery<Array<RowDataPacket & { map_id: string }>>({
    sql: queries.mapPlots.getMapIdByPlotIdForUpdate,
    params: [ plotId, plantingYear, ],
  });

  return results[0]?.map_id ?? null;
}

/** Writes a resized plot's new size to its placement in the year. */
async function setPlacementSize(executor: Transaction, plotId: string, plantingYear: number,
  size: { lengthInInches: number, widthInInches: number }): Promise<void> {
  await executor.execQuery({
    sql: queries.mapPlots.updateSize,
    params: [ size.lengthInInches, size.widthInInches, plotId, plantingYear, ],
  });
}

/**
 * The plots with these ids, as found, each with the map it is on in the year. An id that no plot
 * has is left out of the result.
 */
async function getPlotsByIds(executor: Transaction, plantingYear: number, plotIds: string[]): Promise<PlotToPlace[]> {
  if (plotIds.length === 0) {
    return [];
  }

  const results = await executor.execQuery<PlotPlacementRow[]>({
    sql: queries.mapPlots.buildGetPlotsByIds(plotIds.length),
    params: [ plantingYear, ...plotIds, ],
  });

  return results.map(row => ({
    plotId: row.plot_id,
    friendlyName: row.friendly_name,
    lengthInInches: row.length_in_inches,
    widthInInches: row.width_in_inches,
    mapId: row.map_id,
    placedLengthInInches: row.placed_length_in_inches,
    placedWidthInInches: row.placed_width_in_inches,
  }));
}

/**
 * Makes these the map's placements. A plot already on the map is moved in place and keeps the
 * size it was placed at; a plot no longer listed is taken off; a new one is written with the size
 * it has in the list. An empty list leaves the map with no plots.
 *
 * The caller must hold the map's row (a new map's, or one read `forUpdate`), so no other map write
 * changes the placements between the read and the writes. Every write goes by the primary key, so
 * none takes a gap lock but the insert's own.
 */
async function replacePlacements(executor: Transaction, mapId: string, plantingYear: number,
  placements: NewPlacement[]): Promise<void> {
  const current = await executor.execQuery<Array<RowDataPacket & { plot_id: string }>>({
    sql: queries.mapPlots.getPlotIdsByMapId,
    params: [ mapId, ],
  });
  const currentIds = new Set(current.map(row => row.plot_id));
  const listedIds = new Set(placements.map(placement => placement.plotId));

  const removed = [ ...currentIds, ].filter(plotId => !listedIds.has(plotId));
  const kept = placements.filter(placement => currentIds.has(placement.plotId));
  const added = placements.filter(placement => !currentIds.has(placement.plotId));

  if (removed.length > 0) {
    await executor.execQuery({
      sql: queries.mapPlots.buildDeleteByPlotIds(removed.length),
      params: [ plantingYear, ...removed, ],
    });
  }

  for (const placement of kept) {
    await executor.execQuery({
      sql: queries.mapPlots.updatePosition,
      params: rowMapper.mapPlots.updatePosition.toParams(plantingYear, placement),
    });
  }

  if (added.length > 0) {
    await executor.execQuery({
      sql: queries.mapPlots.buildInsert(added.length),
      params: rowMapper.mapPlots.insert.toParams(mapId, plantingYear, added),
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
  yearExists,
  getLatestYear,
  getMapIdsOfYear,
  nameIsTaken,
  nameIsTakenByOtherMap,
  updateMapFields,
  getMapPlots,
  getMapIdOfPlotForUpdate,
  setPlacementSize,
  getPlotsByIds,
  replacePlacements,
  getMapWithPlots,
  deleteMapById,
}
