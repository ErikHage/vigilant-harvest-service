import { RowDataPacket } from '@feral-auth/persistence-tools/database';

/*
 * A garden map and the plots placed on it. See map-geometry for the coordinate system: integer
 * inches from the top-left corner, with length on x and width on y.
 *
 * A map belongs to one planting year, fixed when it is made. A plot is on one map at most in each
 * year. A placement keeps the plot's size it was placed at, so an earlier year's map keeps its
 * beds as they were when a plot is resized later.
 */

/** Where the request puts one plot. */
export interface PlacementRequest {
  plotId: string,
  x: number, // int, >= 0
  y: number, // int, >= 0
  rotated: boolean, // false when it isn't sent
}

/** A placement to write: where the request puts the plot, and the size it is placed at. */
export interface NewPlacement extends PlacementRequest {
  lengthInInches: number, // the plot's own, before any turn
  widthInInches: number,
}

export interface MapCreateRequest {
  plantingYear: number, // int; a year that exists
  name: string,
  description?: string,
  lengthInInches: number, // int, > 0
  widthInInches: number, // int, > 0
  plots?: PlacementRequest[], // left out is a map with no plots
}

/**
 * A field left out is undefined, and keeps what is stored. A description sent as null is cleared.
 * A `plots` list that is sent replaces every placement on the map, and an empty one clears them.
 */
export interface MapUpdateRequest {
  mapId: string,
  name?: string,
  description?: string | null,
  lengthInInches?: number,
  widthInInches?: number,
  plots?: PlacementRequest[],
}

/** A map's own fields, as the list returns them. */
export interface GardenMap {
  mapId: string,
  plantingYear: number,
  name: string,
  description: string | null,
  lengthInInches: number,
  widthInInches: number,
}

/** A plot on a map: the plot's own fields, then where it is. */
export interface MapPlot {
  plotId: string,
  friendlyName: string,
  plotType: string,
  isActive: boolean,
  lengthInInches: number, // the placement's length: the plot's own, before any turn, when it was placed
  widthInInches: number, // the placement's width: the plot's own, before any turn, when it was placed
  x: number,
  y: number,
  rotated: boolean,
}

export interface GardenMapWithPlots extends GardenMap {
  plots: MapPlot[],
}

export interface MapPlotResponse {
  plotId: string,
  friendlyName: string,
  plotType: string,
  isActive: boolean,
  x: number,
  y: number,
  rotated: boolean,
  lengthOnMap: number, // x extent, after any turn
  widthOnMap: number, // y extent, after any turn
}

export interface MapResponse {
  mapId: string,
  plantingYear: number,
  name: string,
  description: string | null,
  lengthInInches: number,
  widthInInches: number,
}

export interface MapWithPlotsResponse extends MapResponse {
  plots: MapPlotResponse[],
}

/** Which map a plot is on. A plot on no map has none. */
export interface Placement {
  plotId: string,
  mapId: string,
  mapName: string,
}

export interface PlacementResponse {
  plotId: string,
  mapId: string,
  mapName: string,
}

export interface MapRow extends RowDataPacket {
  map_id: string,
  planting_year: number,
  name: string,
  description: string | null, // TEXT, nullable
  length_in_inches: number,
  width_in_inches: number,
}

/** A placement joined to its plot. The size is the placement's own. */
export interface MapPlotRow extends RowDataPacket {
  plot_id: string,
  map_id: string,
  friendly_name: string,
  plot_type: string,
  is_active: number, // TINYINT: 1 or 0
  length_in_inches: number,
  width_in_inches: number,
  x: number,
  y: number,
  rotated: number, // TINYINT: 1 or 0
}

/** A placement joined to its map's name. */
export interface PlacementRow extends RowDataPacket {
  plot_id: string,
  map_id: string,
  map_name: string,
}

/**
 * A plot a request names: its own size, and the map it is on in the map's year, if any, with the
 * size it was placed at there.
 */
export interface PlotPlacementRow extends RowDataPacket {
  plot_id: string,
  friendly_name: string,
  length_in_inches: number,
  width_in_inches: number,
  map_id: string | null,
  placed_length_in_inches: number | null,
  placed_width_in_inches: number | null,
}
