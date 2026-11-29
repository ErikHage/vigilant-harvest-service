/*
 * The geometry of a garden map. Pure functions over integer inches, with no database access.
 *
 * The origin is the map's top-left (northwest) corner. x goes east and y goes south. Length is
 * always the x extent and width is always the y extent. A plot that is not rotated has its length
 * on x. A rotated plot is turned 90 degrees, so its length lies on y.
 */

/** The size of a map, or of a plot before it is placed. */
export interface Dimensions {
  lengthInInches: number,
  widthInInches: number,
}

/** Where a plot sits on a map: its top-left corner, and whether it is turned 90 degrees. */
export interface Position {
  x: number,
  y: number,
  rotated: boolean,
}

/** The rectangle a placed plot covers on its map. */
export interface Footprint {
  x: number,
  y: number,
  lengthOnMap: number, // x extent
  widthOnMap: number, // y extent
}

/** A placed plot, as the layout check sees it. */
export interface PlacedPlot {
  plotId: string,
  footprint: Footprint,
}

/** Every reason a layout is not valid. Both lists are empty for a valid layout. */
export interface LayoutProblems {
  outOfBounds: string[], // plot ids, in the order given
  overlapping: Array<[ string, string ]>, // pairs of plot ids, each pair in the order given
}

export function footprintOf(position: Position, plot: Dimensions): Footprint {
  return {
    x: position.x,
    y: position.y,
    lengthOnMap: position.rotated ? plot.widthInInches : plot.lengthInInches,
    widthOnMap: position.rotated ? plot.lengthInInches : plot.widthInInches,
  };
}

/** True when the two rectangles share a positive area. Rectangles that only touch do not overlap. */
export function overlaps(a: Footprint, b: Footprint): boolean {
  return a.x < b.x + b.lengthOnMap
    && b.x < a.x + a.lengthOnMap
    && a.y < b.y + b.widthOnMap
    && b.y < a.y + a.widthOnMap;
}

/** True when the rectangle lies fully inside the map. A rectangle on the map's edge is inside. */
export function fitsWithin(footprint: Footprint, map: Dimensions): boolean {
  return footprint.x >= 0
    && footprint.y >= 0
    && footprint.x + footprint.lengthOnMap <= map.lengthInInches
    && footprint.y + footprint.widthOnMap <= map.widthInInches;
}

/** Every plot that goes past the map's edge, and every pair of plots that overlap. */
export function findLayoutProblems(map: Dimensions, plots: PlacedPlot[]): LayoutProblems {
  const outOfBounds = plots
    .filter(plot => !fitsWithin(plot.footprint, map))
    .map(plot => plot.plotId);

  const overlapping: Array<[ string, string ]> = [];
  for (let i = 0; i < plots.length; i++) {
    for (let j = i + 1; j < plots.length; j++) {
      if (overlaps(plots[i]!.footprint, plots[j]!.footprint)) {
        overlapping.push([ plots[i]!.plotId, plots[j]!.plotId, ]);
      }
    }
  }

  return { outOfBounds, overlapping, };
}

export function hasLayoutProblems(problems: LayoutProblems): boolean {
  return problems.outOfBounds.length > 0 || problems.overlapping.length > 0;
}
