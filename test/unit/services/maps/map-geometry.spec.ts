import { describe, expect, it } from 'vitest';

import {
  findLayoutProblems,
  fitsWithin,
  Footprint,
  footprintOf,
  hasLayoutProblems,
  overlaps,
  PlacedPlot
} from '../../../../src/services/maps/map-geometry';

// a footprint by its corner and its extents: x, y, length on x, width on y
function box(x: number, y: number, lengthOnMap: number, widthOnMap: number): Footprint {
  return { x, y, lengthOnMap, widthOnMap, };
}

function placed(plotId: string, footprint: Footprint): PlacedPlot {
  return { plotId, footprint, };
}

const map = { lengthInInches: 100, widthInInches: 50, };

describe('footprintOf', () => {
  const bed = { lengthInInches: 96, widthInInches: 48, };

  it('puts the length on x when the plot is not rotated', () => {
    expect(footprintOf({ x: 10, y: 20, rotated: false, }, bed)).toEqual(box(10, 20, 96, 48));
  });

  it('puts the length on y when the plot is rotated', () => {
    expect(footprintOf({ x: 10, y: 20, rotated: true, }, bed)).toEqual(box(10, 20, 48, 96));
  });
});

describe('overlaps', () => {
  const a = box(0, 0, 10, 10);

  it.each([
    [ 'is the same rectangle', box(0, 0, 10, 10), ],
    [ 'covers part of it', box(5, 5, 10, 10), ],
    [ 'lies fully inside it', box(2, 2, 3, 3), ],
    [ 'contains it', box(-5, -5, 20, 20), ],
    [ 'crosses it as a bar', box(4, -5, 2, 20), ],
    [ 'covers one inch of it', box(9, 9, 10, 10), ],
  ])('is true when the other rectangle %s', (_, b) => {
    expect(overlaps(a, b)).toBe(true);
    expect(overlaps(b, a)).toBe(true);
  });

  it.each([
    [ 'shares the east edge', box(10, 0, 10, 10), ],
    [ 'shares the south edge', box(0, 10, 10, 10), ],
    [ 'shares the west edge', box(-10, 0, 10, 10), ],
    [ 'shares the north edge', box(0, -10, 10, 10), ],
    [ 'touches only a corner', box(10, 10, 10, 10), ],
    [ 'is apart on x', box(20, 0, 10, 10), ],
    [ 'is apart on y', box(0, 20, 10, 10), ],
    [ 'lines up on x but is apart on y', box(2, 15, 3, 3), ],
  ])('is false when the other rectangle %s', (_, b) => {
    expect(overlaps(a, b)).toBe(false);
    expect(overlaps(b, a)).toBe(false);
  });
});

describe('fitsWithin', () => {
  it.each([
    [ 'fills the map', box(0, 0, 100, 50), ],
    [ 'touches the east and south edges', box(90, 40, 10, 10), ],
    [ 'is in the middle', box(40, 20, 10, 10), ],
  ])('is true for a plot that %s', (_, footprint) => {
    expect(fitsWithin(footprint, map)).toBe(true);
  });

  it.each([
    [ 'starts west of the map', box(-1, 0, 10, 10), ],
    [ 'starts north of the map', box(0, -1, 10, 10), ],
    [ 'goes past the east edge', box(91, 0, 10, 10), ],
    [ 'goes past the south edge', box(0, 41, 10, 10), ],
    [ 'is longer than the map', box(0, 0, 101, 10), ],
  ])('is false for a plot that %s', (_, footprint) => {
    expect(fitsWithin(footprint, map)).toBe(false);
  });

  it('checks a rotated plot by its size after the turn', () => {
    const bed = { lengthInInches: 60, widthInInches: 10, };

    expect(fitsWithin(footprintOf({ x: 0, y: 0, rotated: false, }, bed), map)).toBe(true);
    expect(fitsWithin(footprintOf({ x: 0, y: 0, rotated: true, }, bed), map)).toBe(false);
  });
});

describe('findLayoutProblems', () => {
  it('finds nothing in an empty layout', () => {
    const problems = findLayoutProblems(map, []);

    expect(problems).toEqual({ outOfBounds: [], overlapping: [], });
    expect(hasLayoutProblems(problems)).toBe(false);
  });

  it('finds nothing in plots that only share edges', () => {
    const problems = findLayoutProblems(map, [
      placed('west', box(0, 0, 50, 50)),
      placed('north-east', box(50, 0, 50, 25)),
      placed('south-east', box(50, 25, 50, 25)),
    ]);

    expect(hasLayoutProblems(problems)).toBe(false);
  });

  it('names every plot out of bounds, in the order given', () => {
    const problems = findLayoutProblems(map, [
      placed('east', box(95, 0, 10, 10)),
      placed('inside', box(0, 0, 10, 10)),
      placed('south', box(0, 45, 10, 10)),
    ]);

    expect(problems.outOfBounds).toEqual([ 'east', 'south', ]);
    expect(hasLayoutProblems(problems)).toBe(true);
  });

  it('names every overlapping pair once, in the order given', () => {
    const problems = findLayoutProblems(map, [
      placed('a', box(0, 0, 20, 20)),
      placed('b', box(10, 10, 20, 20)),
      placed('c', box(70, 0, 10, 10)),
      placed('d', box(15, 15, 2, 2)),
    ]);

    expect(problems.overlapping).toEqual([ [ 'a', 'b', ], [ 'a', 'd', ], [ 'b', 'd', ], ]);
    expect(problems.outOfBounds).toEqual([]);
  });

  it('finds both kinds of problem at once', () => {
    const problems = findLayoutProblems(map, [
      placed('a', box(0, 0, 20, 20)),
      placed('b', box(10, 10, 20, 20)),
      placed('c', box(90, 0, 20, 10)),
    ]);

    expect(problems).toEqual({ outOfBounds: [ 'c', ], overlapping: [ [ 'a', 'b', ], ], });
  });
});
