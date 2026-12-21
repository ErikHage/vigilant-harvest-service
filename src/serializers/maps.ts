import { Request } from 'express';

import { BadRequestError } from '../errors/common';
import { footprintOf } from '../services/maps/map-geometry';
import {
  GardenMap,
  GardenMapWithPlots,
  MapCreateRequest,
  MapPlot,
  MapPlotResponse,
  MapResponse,
  MapUpdateRequest,
  MapWithPlotsResponse,
  Placement,
  PlacementRequest,
  PlacementResponse
} from '../services/maps/types';
import {
  bodyOf,
  clearable,
  ifSent,
  INT_MAX,
  optionalBoolean,
  optionalString,
  requiredInteger,
  requiredList,
  requiredObject,
  requiredString,
  requiredYear,
  routeParam,
  TEXT_BYTES
} from '../validation';

const NAME = { maxLength: 255, };
const TEXT = { maxBytes: TEXT_BYTES, };
const ID = { maxLength: 36, };
/** A map must have a size. A plot may be 0 inches on a side, as the plot API allows. */
const MAP_INCHES = { min: 1, max: INT_MAX, };
/** A position is measured from the map's top-left corner, so it is never negative. */
const COORDINATE = { min: 0, max: INT_MAX, };

/** The plots a request places: a list of { plotId, x, y, rotated }, in which no plot appears twice. */
function placementsOf(value: unknown): PlacementRequest[] {
  const firstIndexOf = new Map<string, number>();

  return requiredList(value, 'plots').map((entry, index) => {
    const field = `plots[${index}]`;
    const placement = requiredObject(entry, field);
    const plotId = requiredString(placement.plotId, `${field}.plotId`, ID);

    const earlier = firstIndexOf.get(plotId);
    if (earlier !== undefined) {
      throw new BadRequestError(`${field}.plotId repeats plots[${earlier}].plotId`);
    }
    firstIndexOf.set(plotId, index);

    return {
      plotId,
      x: requiredInteger(placement.x, `${field}.x`, COORDINATE),
      y: requiredInteger(placement.y, `${field}.y`, COORDINATE),
      rotated: optionalBoolean(placement.rotated, `${field}.rotated`) ?? false,
    };
  });
}

function mapPlotToResponse(plot: MapPlot): MapPlotResponse {
  const footprint = footprintOf(plot, plot);

  return {
    plotId: plot.plotId,
    friendlyName: plot.friendlyName,
    plotType: plot.plotType,
    isActive: plot.isActive,
    x: plot.x,
    y: plot.y,
    rotated: plot.rotated,
    lengthOnMap: footprint.lengthOnMap,
    widthOnMap: footprint.widthOnMap,
  };
}

const maps = {
  fromCreateRequest: function(req: Request): MapCreateRequest {
    const body = bodyOf(req);

    return {
      plantingYear: requiredYear(body.plantingYear, 'plantingYear'),
      name: requiredString(body.name, 'name', NAME),
      description: optionalString(body.description, 'description', TEXT),
      lengthInInches: requiredInteger(body.lengthInInches, 'lengthInInches', MAP_INCHES),
      widthInInches: requiredInteger(body.widthInInches, 'widthInInches', MAP_INCHES),
      plots: body.plots === undefined || body.plots === null ? undefined : placementsOf(body.plots),
    };
  },

  /**
   * A field left out keeps what is stored. A description sent as null, or '', is cleared. The
   * year is fixed when the map is made, so a PATCH that sends one is refused rather than ignored.
   */
  fromUpdateRequest: function(req: Request): MapUpdateRequest {
    const body = bodyOf(req);

    if (body.plantingYear !== undefined) {
      throw new BadRequestError('plantingYear can\'t be changed: a map stays in the year it was made in');
    }

    return {
      mapId: routeParam(req, 'mapId'),
      name: ifSent(body.name, value => requiredString(value, 'name', NAME)),
      description: clearable(body.description, value => optionalString(value, 'description', TEXT)),
      lengthInInches: ifSent(body.lengthInInches, value => requiredInteger(value, 'lengthInInches', MAP_INCHES)),
      widthInInches: ifSent(body.widthInInches, value => requiredInteger(value, 'widthInInches', MAP_INCHES)),
      plots: ifSent(body.plots, placementsOf),
    };
  },

  /** The year whose maps a list, or a list of placements, is for: `?plantingYear=`, required. */
  yearFromQuery: function(req: Request): number {
    return requiredYear(req.query.plantingYear, 'plantingYear');
  },

  toResponse: function(map: GardenMap): MapResponse {
    return {
      mapId: map.mapId,
      plantingYear: map.plantingYear,
      name: map.name,
      description: map.description,
      lengthInInches: map.lengthInInches,
      widthInInches: map.widthInInches,
    };
  },

  toResponseWithPlots: function(map: GardenMapWithPlots): MapWithPlotsResponse {
    return {
      ...maps.toResponse(map),
      plots: map.plots.map(mapPlotToResponse),
    };
  },
};

const placements = {
  toResponse: function(placement: Placement): PlacementResponse {
    return {
      plotId: placement.plotId,
      mapId: placement.mapId,
      mapName: placement.mapName,
    };
  },
};

export default {
  maps,
  placements,
}
