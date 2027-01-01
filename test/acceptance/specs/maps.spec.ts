import { afterEach, describe, it } from 'vitest';

import { createAcceptanceDsl } from '../dsl/acceptance-dsl';

// A plot is 96 inches long and 48 wide, and a map 200 by 100, unless a step says otherwise.
// x and y are a plot's top-left corner. Length lies on x, and a rotated plot's length lies on y.
describe('maps', () => {
  const { maps, plots, plantingYears, cleanup, } = createAcceptanceDsl();

  afterEach(cleanup);

  describe('a map and its plots', () => {
    it('creates a map with plots that share an edge, and reads it back', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');

      await maps.createMap('as: gardener', 'map: garden',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 96', 'y: 0');

      await maps.checkMap('as: gardener', 'map: garden');
      await maps.checkListed('as: gardener', 'map: garden');
    });

    it('creates a map with no plots', async () => {
      await maps.createMap('as: gardener', 'map: garden');

      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('reads a rotated plot by its size on the map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');

      await maps.createMap('as: gardener', 'map: garden', 'plot: north-bed', 'x: 0', 'y: 0', 'rotated: true');

      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('moves, adds and removes plots', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: garden', 'plot: north-bed', 'x: 0', 'y: 0');

      await maps.placePlots('as: gardener', 'map: garden',
        'plot: north-bed', 'x: 100', 'y: 50',
        'plot: south-bed', 'x: 0', 'y: 0');
      await maps.checkMap('as: gardener', 'map: garden');

      await maps.placePlots('as: gardener', 'map: garden', 'plot: south-bed', 'x: 0', 'y: 52');
      await maps.checkMap('as: gardener', 'map: garden');
    });

    // Each plot moves into the other's place, which a check of one move at a time would reject
    it('swaps two plots in one update', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: garden',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 96', 'y: 0');

      await maps.placePlots('as: gardener', 'map: garden',
        'plot: north-bed', 'x: 96', 'y: 0',
        'plot: south-bed', 'x: 0', 'y: 0');

      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('takes every plot off a map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: garden', 'plot: north-bed', 'x: 0', 'y: 0');

      await maps.removeAllPlots('as: gardener', 'map: garden');

      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('resizes a map to fit its plots exactly', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: garden',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 96', 'y: 0');

      await maps.resizeMap('as: gardener', 'map: garden', 'lengthInInches: 192', 'widthInInches: 48');

      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('renames a map', async () => {
      await maps.createMap('as: gardener', 'map: garden');

      await maps.renameMap('as: gardener', 'map: garden');

      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('accepts a map saved under the name it has', async () => {
      await maps.createMap('as: gardener', 'map: garden');

      await maps.renameMap('as: gardener', 'map: garden', 'nameOf: garden');

      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('clears a description', async () => {
      await maps.createMap('as: gardener', 'map: garden');

      await maps.clearDescription('as: gardener', 'map: garden');

      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('deletes a map, and keeps its plots free for another', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: garden', 'plot: north-bed', 'x: 0', 'y: 0');

      await maps.deleteMap('as: gardener', 'map: garden');

      await plots.checkPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: new-garden', 'plot: north-bed', 'x: 0', 'y: 0');
    });

    it('finds no map that was never created', async () => {
      await maps.checkUnknownMapIsNotFound('as: gardener');
    });
  });

  describe('which map each plot is on', () => {
    it('lists plots on two maps, each with its own map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await plots.createPlot('as: gardener', 'plot: east-bed');
      await maps.createMap('as: gardener', 'map: front',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 96', 'y: 0');
      await maps.createMap('as: gardener', 'map: back', 'plot: east-bed', 'x: 0', 'y: 0');

      await maps.checkPlacements('as: gardener',
        'plot: north-bed', 'map: front',
        'plot: south-bed', 'map: front',
        'plot: east-bed', 'map: back');
    });

    it('leaves out a plot on no map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: loose-bed');
      await maps.createMap('as: gardener', 'map: front', 'plot: north-bed', 'x: 0', 'y: 0');

      await maps.checkPlacements('as: gardener', 'plot: north-bed', 'map: front');
      await maps.checkNotPlaced('as: gardener', 'plot: loose-bed');
    });

    it('follows a plot moved to another map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: front', 'plot: north-bed', 'x: 0', 'y: 0');
      await maps.createMap('as: gardener', 'map: back');

      await maps.removeAllPlots('as: gardener', 'map: front');
      await maps.placePlots('as: gardener', 'map: back', 'plot: north-bed', 'x: 0', 'y: 0');

      await maps.checkPlacements('as: gardener', 'plot: north-bed', 'map: back');
    });

    it('leaves out the plots of a deleted map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: front', 'plot: north-bed', 'x: 0', 'y: 0');

      await maps.deleteMap('as: gardener', 'map: front');

      await maps.checkNotPlaced('as: gardener', 'plot: north-bed');
    });
  });

  describe('rejections', () => {
    it.each([
      'no planting year',
      'a planting year that does not exist',
      'no name',
      'a length of 0',
      'a width that is not a whole number',
      'plots that are not a list',
      'a plot with no plotId',
      'a plot with a negative x',
      'a rotated that is not true or false',
    ])('rejects a map with %s', async problem => {
      await maps.checkInvalidMapIsRejected('as: gardener', `problem: ${problem}`);
    });

    it('rejects a second map with the same name', async () => {
      await maps.createMap('as: gardener', 'map: garden');

      await maps.checkTakenNameIsRejected('as: gardener', 'map: garden');
    });

    it('rejects renaming a map to a name another has, and changes nothing', async () => {
      await maps.createMap('as: gardener', 'map: garden');
      await maps.createMap('as: gardener', 'map: orchard');

      await maps.checkRenameToTakenNameIsRejected('as: gardener', 'map: orchard', 'taken: garden');
    });

    it('rejects plots that overlap, and changes nothing', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: garden', 'plot: north-bed', 'x: 0', 'y: 0');

      await maps.checkOverlapIsRejected('as: gardener', 'map: garden', 'overlapping: north-bed, south-bed',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 95', 'y: 47');
    });

    it('rejects a plot past the edge of the map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: garden');

      await maps.checkPlotPastEdgeIsRejected('as: gardener', 'map: garden', 'outside: north-bed',
        'plot: north-bed', 'x: 105', 'y: 0');
    });

    // 48 by 96 once turned: it fits at y 4, and its end is at 100, the map's edge
    it('rejects a rotated plot that reaches past the edge of the map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: garden', 'plot: north-bed', 'x: 0', 'y: 4', 'rotated: true');

      await maps.checkPlotPastEdgeIsRejected('as: gardener', 'map: garden', 'outside: north-bed',
        'plot: north-bed', 'x: 0', 'y: 5', 'rotated: true');
    });

    it('rejects a plot that is on another map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: garden', 'plot: north-bed', 'x: 0', 'y: 0');
      await maps.createMap('as: gardener', 'map: back-yard');

      await maps.checkPlotOnAnotherMapIsRejected('as: gardener', 'map: back-yard', 'plot: north-bed');
    });

    it('rejects a new map with a plot that is on another map, and makes no map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: garden', 'plot: north-bed', 'x: 0', 'y: 0');

      await maps.checkNewMapWithPlotOnAnotherMapIsRejected('as: gardener', 'plot: north-bed');
    });

    it('rejects a plot that does not exist', async () => {
      await maps.createMap('as: gardener', 'map: garden');

      await maps.checkUnknownPlotIsRejected('as: gardener', 'map: garden');
    });

    it('rejects a plot placed twice', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: garden');

      await maps.checkRepeatedPlotIsRejected('as: gardener', 'map: garden', 'plot: north-bed');
    });

    it('rejects shrinking a map past one of its plots', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: garden',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 96', 'y: 0');

      await maps.checkShrinkPastPlotIsRejected('as: gardener', 'map: garden',
        'lengthInInches: 191', 'widthInInches: 100', 'cutOff: south-bed');
    });
  });

  // Each step sends its requests at once, so the map writes' transactions run side by side. They
  // deadlocked in MySQL, and the service answered 500. Adding a plot that is on no map is the case
  // that deadlocked, on a map with plots and on one without.
  describe('years', () => {
    it('lists a map in its own year only', async () => {
      await plantingYears.createYear('as: gardener', 'year: this-season');
      await plantingYears.createYear('as: gardener', 'year: other-season');

      await maps.createMap('as: gardener', 'map: garden', 'year: this-season');

      await maps.checkListed('as: gardener', 'map: garden');
      await maps.checkNotListed('as: gardener', 'map: garden', 'year: other-season');
    });

    it('lets two years each have a map of the same name', async () => {
      await plantingYears.createYear('as: gardener', 'year: this-season');
      await plantingYears.createYear('as: gardener', 'year: other-season');
      await maps.createMap('as: gardener', 'map: garden', 'year: this-season');

      await maps.createMap('as: gardener', 'map: same-garden', 'year: other-season', 'nameOf: garden');

      await maps.checkListed('as: gardener', 'map: garden');
      await maps.checkListed('as: gardener', 'map: same-garden');
    });

    it('renames a map to a name that only another year has', async () => {
      await plantingYears.createYear('as: gardener', 'year: this-season');
      await plantingYears.createYear('as: gardener', 'year: other-season');
      await maps.createMap('as: gardener', 'map: garden', 'year: this-season');
      await maps.createMap('as: gardener', 'map: orchard', 'year: other-season');

      await maps.renameMap('as: gardener', 'map: orchard', 'nameOf: garden');

      await maps.checkMap('as: gardener', 'map: orchard');
    });

    it('puts a plot on one map in each of two years', async () => {
      await plantingYears.createYear('as: gardener', 'year: this-season');
      await plantingYears.createYear('as: gardener', 'year: other-season');
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: garden', 'year: this-season', 'plot: north-bed', 'x: 0', 'y: 0');

      await maps.createMap('as: gardener', 'map: other-garden', 'year: other-season', 'plot: north-bed', 'x: 100', 'y: 0');

      await maps.checkPlacements('as: gardener', 'plot: north-bed', 'map: garden');
      await maps.checkPlacements('as: gardener', 'plot: north-bed', 'map: other-garden');
    });

    it('rejects a list of maps, or of placements, with no year', async () => {
      await maps.checkListWithoutYearIsRejected('as: gardener');
    });

    it('rejects moving a map to another year', async () => {
      await maps.createMap('as: gardener', 'map: garden');

      await maps.checkYearChangeIsRejected('as: gardener', 'map: garden');
    });
  });

  // A placement keeps the plot's size it was placed at. Resizing a plot resizes its placement in
  // the latest year only, so an earlier year's map keeps its beds as they were.
  describe('sizes across years', () => {
    it('leaves an earlier year\'s map as it was when a plot grows, even into a neighbor there', async () => {
      await plantingYears.createYear('as: gardener', 'year: earlier');
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: old-garden', 'year: earlier',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 100', 'y: 0');
      await plantingYears.createYear('as: gardener', 'year: later', 'previous: earlier');

      await plots.updatePlot('as: gardener', 'plot: north-bed', 'lengthInInches: 150');

      await maps.checkMap('as: gardener', 'map: old-garden');
    });

    it('keeps the size a plot was placed at when it is moved on its map', async () => {
      await plantingYears.createYear('as: gardener', 'year: earlier');
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: old-garden', 'year: earlier', 'plot: north-bed', 'x: 0', 'y: 0');
      await plantingYears.createYear('as: gardener', 'year: later', 'previous: earlier');
      await plots.updatePlot('as: gardener', 'plot: north-bed', 'lengthInInches: 120');

      await maps.placePlots('as: gardener', 'map: old-garden', 'plot: north-bed', 'x: 0', 'y: 52');

      await maps.checkMap('as: gardener', 'map: old-garden');
    });

    it('places a plot taken off a map and put back at its size now', async () => {
      await plantingYears.createYear('as: gardener', 'year: earlier');
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: old-garden', 'year: earlier',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 0', 'y: 52');
      await plantingYears.createYear('as: gardener', 'year: later', 'previous: earlier');
      await plots.updatePlot('as: gardener', 'plot: north-bed', 'lengthInInches: 120');
      await maps.placePlots('as: gardener', 'map: old-garden', 'plot: south-bed', 'x: 0', 'y: 52');

      await maps.placePlots('as: gardener', 'map: old-garden',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 0', 'y: 52');

      await maps.checkMap('as: gardener', 'map: old-garden');
    });
  });

  describe('copying a year\'s maps', () => {
    it('copies the chosen maps into a new year, and leaves the rest', async () => {
      await plantingYears.createYear('as: gardener', 'year: earlier');
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: front', 'year: earlier',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 104', 'y: 0', 'rotated: true');
      await maps.createMap('as: gardener', 'map: back', 'year: earlier');

      await plantingYears.createYear('as: gardener', 'year: later', 'previous: earlier', 'copy: front');

      await maps.checkMap('as: gardener', 'map: front-later');
      await maps.checkListed('as: gardener', 'map: front-later');
      await maps.checkNotListed('as: gardener', 'map: back', 'year: later');
      await maps.checkPlacements('as: gardener', 'plot: north-bed', 'map: front-later', 'plot: south-bed', 'map: front-later');
      await maps.checkMap('as: gardener', 'map: front');
      await maps.checkPlacements('as: gardener', 'plot: north-bed', 'map: front', 'plot: south-bed', 'map: front');
    });

    it('copies no map when none is chosen', async () => {
      await plantingYears.createYear('as: gardener', 'year: earlier');
      await maps.createMap('as: gardener', 'map: front', 'year: earlier');

      await plantingYears.createYear('as: gardener', 'year: later', 'previous: earlier');

      await maps.checkNoMaps('as: gardener', 'year: later');
    });

    it('resizes a plot on the copy, and leaves the map it was copied from', async () => {
      await plantingYears.createYear('as: gardener', 'year: earlier');
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: front', 'year: earlier', 'plot: north-bed', 'x: 0', 'y: 0');
      await plantingYears.createYear('as: gardener', 'year: later', 'previous: earlier', 'copy: front');

      await plots.updatePlot('as: gardener', 'plot: north-bed', 'lengthInInches: 120');

      await maps.checkMap('as: gardener', 'map: front-later');
      await maps.checkMap('as: gardener', 'map: front');
    });

    it('copies a placement at the size it had, not the plot\'s size now', async () => {
      await plantingYears.createYear('as: gardener', 'year: earliest');
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: front', 'year: earliest', 'plot: north-bed', 'x: 0', 'y: 0');
      await plantingYears.createYear('as: gardener', 'year: earlier', 'previous: earliest');
      await plots.updatePlot('as: gardener', 'plot: north-bed', 'lengthInInches: 120');

      await plantingYears.createYear('as: gardener', 'year: later', 'previous: earliest', 'copy: front');

      await maps.checkMap('as: gardener', 'map: front-later');
    });

    it('rejects copying a map of another year, and makes no year', async () => {
      await plantingYears.createYear('as: gardener', 'year: earlier');
      await plantingYears.createYear('as: gardener', 'year: other-season');
      await maps.createMap('as: gardener', 'map: elsewhere', 'year: other-season');

      await plantingYears.checkMapCopyIsRejected('as: gardener', 'previous: earlier', 'copy: elsewhere');
    });
  });

  describe('writes at the same time', () => {
    it('creates maps with plots at the same time', async () => {
      await maps.createMapsTogether('as: gardener', 'maps: 8', 'plotsEach: 2');
    });

    it('adds a plot to maps that have plots, at the same time', async () => {
      await maps.createMapsTogether('as: gardener', 'maps: 8', 'plotsEach: 1');

      await maps.updateMapsTogether('as: gardener', 'expect: every one succeeds');
    });

    it('adds a plot to maps that have none, at the same time', async () => {
      await maps.createMapsTogether('as: gardener', 'maps: 8', 'plotsEach: 0');

      await maps.updateMapsTogether('as: gardener', 'expect: every one succeeds');
    });
  });

  describe('plots that are on a map', () => {
    it('lets a placed plot grow until it touches its neighbor', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: garden',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 100', 'y: 0');

      await plots.updatePlot('as: gardener', 'plot: north-bed', 'lengthInInches: 100');

      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('rejects growing a placed plot into its neighbor', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: garden',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 100', 'y: 0');

      await plots.checkResizeIsRejectedWhileOnMap('as: gardener', 'plot: north-bed', 'lengthInInches: 101');
      await maps.checkMap('as: gardener', 'map: garden');
    });

    it('rejects growing a placed plot past the edge of its map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await maps.createMap('as: gardener', 'map: garden', 'plot: north-bed', 'x: 104', 'y: 0');

      await plots.checkResizeIsRejectedWhileOnMap('as: gardener', 'plot: north-bed', 'lengthInInches: 97');
    });

    it('takes a deleted plot off its map', async () => {
      await plots.createPlot('as: gardener', 'plot: north-bed');
      await plots.createPlot('as: gardener', 'plot: south-bed');
      await maps.createMap('as: gardener', 'map: garden',
        'plot: north-bed', 'x: 0', 'y: 0',
        'plot: south-bed', 'x: 96', 'y: 0');

      await plots.deletePlot('as: gardener', 'plot: south-bed');

      await maps.checkNotOnMap('as: gardener', 'map: garden', 'plot: south-bed');
    });
  });
});
