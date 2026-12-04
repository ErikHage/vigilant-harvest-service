import { RowDataPacket } from 'mysql2';

/*
 * A garden map and the plots placed on it. See map-geometry for the coordinate system: integer
 * inches from the top-left corner, with length on x and width on y.
 */

/** Where the request puts one plot. */
export interface PlacementRequest {
  plotId: string,
  x: number, // int, >= 0
  y: number, // int, >= 0
  rotated: boolean, // false when it isn't sent
}

export interface MapCreateRequest {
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
  lengthInInches: number, // the plot's own length, before any turn
  widthInInches: number, // the plot's own width, before any turn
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
  name: string,
  description: string | null, // TEXT, nullable
  length_in_inches: number,
  width_in_inches: number,
}

/** A placement joined to its plot. */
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

/** A plot a request names, with the map it is on now, if any. */
export interface PlotPlacementRow extends RowDataPacket {
  plot_id: string,
  friendly_name: string,
  length_in_inches: number,
  width_in_inches: number,
  map_id: string | null,
}
