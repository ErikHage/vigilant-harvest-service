import { randomUUID } from 'crypto';

import db, { Transaction } from '../../database';
import { ensureError, FeralError } from '../../errors';
import { ConflictError, ValidationError } from '../../errors/common';
import datasource from './maps-mysql-datasource';
import { Dimensions, findLayoutProblems, footprintOf, hasLayoutProblems, Position } from './map-geometry';
import {
  GardenMap,
  GardenMapWithPlots,
  MapCreateRequest,
  MapUpdateRequest,
  NewPlacement,
  Placement,
  PlacementRequest
} from './types';

/** A plot as the layout check needs it: its id, its name for the message, its size and position. */
interface LayoutPlot extends Dimensions, Position {
  plotId: string,
  friendlyName: string,
}

/**
 * What is wrong with a layout, in words, or undefined when nothing is. It names each plot past the
 * map's edge and each pair of plots that overlap, by their friendly names, which the user knows.
 */
function layoutProblemsMessage(map: Dimensions, plots: LayoutPlot[]): { message: string, debugParams: object } | undefined {
  const problems = findLayoutProblems(map, plots.map(plot => ({ plotId: plot.plotId, footprint: footprintOf(plot, plot), })));

  if (!hasLayoutProblems(problems)) {
    return undefined;
  }

  const nameOf = new Map(plots.map(plot => [ plot.plotId, plot.friendlyName, ]));
  const messages = [
    ...problems.outOfBounds.map(plotId => `Plot "${nameOf.get(plotId)}" does not fit on the map`),
    ...problems.overlapping.map(([ a, b, ]) => `Plots "${nameOf.get(a)}" and "${nameOf.get(b)}" overlap`),
  ];

  return { message: messages.join('. '), debugParams: { map, problems, }, };
}

/** A 400 for a layout the request itself describes. */
function assertLayoutFits(map: Dimensions, plots: LayoutPlot[]): void {
  const problems = layoutProblemsMessage(map, plots);

  if (problems !== undefined) {
    throw new ValidationError(problems.message).withDebugParams(problems.debugParams);
  }
}

/**
 * For a plot upsert, inside its transaction and after its write: when the plot is on a map in the
 * latest planting year, that placement takes the plot's new size, which must still fit the map's
 * layout. A 409 if it does not, since the request was a valid plot that conflicts with the map it
 * is on. The transaction then rolls the write back. A placement in an earlier year keeps the size
 * it was placed at, so the plot may be resized whatever the earlier maps hold.
 *
 * The write has already locked the plot's row. A map write that names this plot reads it with a
 * shared lock, so it waits for this transaction. The placement is locked for the size it is given,
 * and the rest of the map's placements are read with a shared lock, so a map write that is already
 * running finishes first, and this check sees its layout.
 */
async function resizePlacedPlot(transaction: Transaction, plotId: string, size: Dimensions): Promise<void> {
  const latestYear = await datasource.getLatestYear(transaction);

  if (latestYear === null) {
    return;
  }

  const mapId = await datasource.getMapIdOfPlotForUpdate(transaction, plotId, latestYear);

  if (mapId === null) {
    return;
  }

  await datasource.setPlacementSize(transaction, plotId, latestYear, size);

  const map = await datasource.getMap(transaction, mapId);
  const problems = layoutProblemsMessage(map, await datasource.getMapPlots(transaction, mapId, { forShare: true, }));

  if (problems !== undefined) {
    throw new ConflictError(`The new size does not fit the map "${map.name}": ${problems.message}`)
      .withDebugParams({ plotId, ...problems.debugParams, });
  }
}

/** The map a request places plots on: which one, its year, and the size the layout must fit. */
interface MapToPlaceOn extends Dimensions {
  mapId: string,
  plantingYear: number,
}

/**
 * Checks the placements a request sends, then writes them in place of the map's current ones.
 * Every plot must exist (400) and must not be on another map of the year (409), and the layout must
 * fit (400). The serializer has already refused a plot listed twice.
 *
 * A plot already on this map keeps the size it was placed at, even when it is moved or turned. A
 * plot new to it is placed at the plot's size now.
 */
async function placePlots(transaction: Transaction, map: MapToPlaceOn, placements: PlacementRequest[]): Promise<void> {
  const { mapId, plantingYear, } = map;
  const found = await datasource.getPlotsByIds(transaction, plantingYear, placements.map(placement => placement.plotId));
  const plotsById = new Map(found.map(plot => [ plot.plotId, plot, ]));

  const missing = placements.map(placement => placement.plotId).filter(plotId => !plotsById.has(plotId));
  if (missing.length > 0) {
    throw new ValidationError(`No plot has the id ${missing.join(', ')}`).withDebugParams({ mapId, missing, });
  }

  const onOtherMap = found.filter(plot => plot.mapId !== null && plot.mapId !== mapId);
  if (onOtherMap.length > 0) {
    const names = onOtherMap.map(plot => `"${plot.friendlyName}"`).join(', ');
    throw new ConflictError(`Already on another map: ${names}`)
      .withDebugParams({
        mapId,
        plantingYear,
        onOtherMap: onOtherMap.map(plot => ({ plotId: plot.plotId, mapId: plot.mapId, })),
      });
  }

  const sized: NewPlacement[] = placements.map(placement => {
    const plot = plotsById.get(placement.plotId)!;
    const alreadyHere = plot.mapId === mapId;
    return {
      ...placement,
      lengthInInches: alreadyHere ? plot.placedLengthInInches! : plot.lengthInInches,
      widthInInches: alreadyHere ? plot.placedWidthInInches! : plot.widthInInches,
    };
  });

  assertLayoutFits(map, sized.map(placement => ({
    ...placement,
    friendlyName: plotsById.get(placement.plotId)!.friendlyName,
  })));

  await datasource.replacePlacements(transaction, mapId, plantingYear, sized);
}

async function createMap(createRequest: MapCreateRequest): Promise<GardenMapWithPlots> {
  const mapId = randomUUID();

  try {
    await db.withTransaction(async transaction => {
      const { plantingYear, } = createRequest;

      // the year is in the body, so one that doesn't exist is the request's mistake, not a 404
      if (!await datasource.yearExists(transaction, plantingYear)) {
        throw new ValidationError(`No planting year ${plantingYear}`).withDebugParams({ plantingYear, });
      }

      // refused by name, as the app shows a 400's reason; a race onto one is the database's 409
      if (await datasource.nameIsTaken(transaction, plantingYear, createRequest.name)) {
        throw new ValidationError('Map name already in use').withDebugParams({ plantingYear, name: createRequest.name, });
      }

      await datasource.insertMap(transaction, mapId, createRequest);

      if (createRequest.plots !== undefined && createRequest.plots.length > 0) {
        await placePlots(transaction, { ...createRequest, mapId, }, createRequest.plots);
      }
    });

    return await datasource.getMapWithPlots(mapId);
  } catch (err) {
    throw new FeralError('Error creating map', ensureError(err)).withDebugParams(createRequest);
  }
}

async function getMapById(mapId: string): Promise<GardenMapWithPlots> {
  try {
    return await datasource.getMapWithPlots(mapId);
  } catch (err) {
    throw new FeralError('Error fetching map by id', ensureError(err)).withDebugParams({ mapId, });
  }
}

async function listMaps(plantingYear: number): Promise<GardenMap[]> {
  try {
    return await datasource.listMaps(plantingYear);
  } catch (err) {
    throw new FeralError('Error fetching maps', ensureError(err)).withDebugParams({ plantingYear, });
  }
}

/** Which map each placed plot is on in the year, in one read, so a client need not read every map. */
async function listPlacements(plantingYear: number): Promise<Placement[]> {
  try {
    return await datasource.listPlacements(plantingYear);
  } catch (err) {
    throw new FeralError('Error fetching placements', ensureError(err)).withDebugParams({ plantingYear, });
  }
}

/**
 * Writes the fields the PATCH sent. The map's row is locked first, so the layout checked is the
 * layout written. A new size is checked against the plots sent, or against the current plots
 * when none are sent.
 */
async function updateMap(updateRequest: MapUpdateRequest): Promise<GardenMapWithPlots> {
  const { mapId, } = updateRequest;

  try {
    await db.withTransaction(async transaction => {
      const current = await datasource.getMap(transaction, mapId, { forUpdate: true, });

      if (updateRequest.name !== undefined
          && await datasource.nameIsTakenByOtherMap(transaction, current.plantingYear, updateRequest.name, mapId)) {
        throw new ValidationError('Map name already in use').withDebugParams({ name: updateRequest.name, });
      }

      await datasource.updateMapFields(transaction, updateRequest);

      const size: Dimensions = {
        lengthInInches: updateRequest.lengthInInches ?? current.lengthInInches,
        widthInInches: updateRequest.widthInInches ?? current.widthInInches,
      };

      if (updateRequest.plots !== undefined) {
        await placePlots(transaction, { ...size, mapId, plantingYear: current.plantingYear, }, updateRequest.plots);
      } else if (size.lengthInInches !== current.lengthInInches || size.widthInInches !== current.widthInInches) {
        // shared, so a plot upsert that is running finishes first, and its size is the one checked
        assertLayoutFits(size, await datasource.getMapPlots(transaction, mapId, { forShare: true, }));
      }
    });

    return await datasource.getMapWithPlots(mapId);
  } catch (err) {
    throw new FeralError('Error updating map', ensureError(err)).withDebugParams(updateRequest);
  }
}

/**
 * One statement, but run in a transaction so that a deadlock is retried: the cascade deletes the
 * map's placements, which can deadlock with a map write that inserts placements at the same time.
 */
async function deleteMapById(mapId: string): Promise<void> {
  try {
    await db.withTransaction(async transaction => datasource.deleteMapById(transaction, mapId));
  } catch (err) {
    throw new FeralError('Error deleting map by id', ensureError(err)).withDebugParams({ mapId, });
  }
}

export default {
  createMap,
  getMapById,
  listMaps,
  listPlacements,
  updateMap,
  deleteMapById,
  resizePlacedPlot,
}
